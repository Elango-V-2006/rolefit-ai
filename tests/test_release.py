from app import app
from unittest import TestCase
from unittest.mock import patch
from io import BytesIO
from pypdf import PdfReader
from uuid import uuid4


class Release(TestCase):
    def setUp(self):
        self.c = app.test_client()
        self.h = {"Authorization": "Bearer test"}
        self.uid = str(uuid4())
        self.row = {
            "user_id": self.uid,
            "object_path": self.uid + "/" + str(uuid4()) + ".pdf",
        }
        self.subject = {"id": self.uid}

    def download(self):
        return self.c.post("/api/v1/document", json=self.subject, headers=self.h)

    def test_expired_token(self):
        with patch("app.cloud", side_effect=ValueError()):
            self.assertEqual(self.download().status_code, 401)

    def test_missing_or_deleted(self):
        with patch("app.cloud", side_effect=[self.subject, []]):
            self.assertEqual(self.download().status_code, 404)

    def test_other_owner(self):
        with patch(
            "app.cloud",
            side_effect=[self.subject, [dict(self.row, user_id=str(uuid4()))]],
        ):
            self.assertEqual(self.download().status_code, 404)

    def test_download_race(self):
        with patch("app.URL", "https://example.invalid"), patch(
            "app.cloud", side_effect=[self.subject, [self.row], []]
        ), patch("app.urlopen", return_value=BytesIO(b"pdf")):
            self.assertEqual(self.download().status_code, 409)

    def test_download_bytes(self):
        with patch("app.URL", "https://example.invalid"), patch(
            "app.cloud", side_effect=[self.subject, [self.row], [self.row]]
        ), patch("app.urlopen", return_value=BytesIO(b"pdf")):
            r = self.download()
            self.assertEqual(r.data, b"pdf")
            self.assertIn("no-store", r.headers["Cache-Control"])

    def test_admin_range(self):
        with patch("app.cloud", return_value={"app_metadata": {"role": "admin"}}):
            self.assertEqual(
                self.c.post(
                    "/api/v1/admin",
                    headers=self.h,
                    json={"start": "2026-10-01", "end": "2026-09-01"},
                ).status_code,
                400,
            )

    def test_unicode(self):
        for theme in ("modern", "classic", "compact"):
            r = self.c.post(
                "/api/v1/pdf",
                json={
                    "sections": {
                        "Personal": "தமிழ் கணினி பொறியாளர் • Ångström Ω Киев ₹"
                    },
                    "theme": theme,
                },
            )
            self.assertEqual(r.status_code, 200)
            pages = PdfReader(BytesIO(r.data)).pages
            self.assertEqual(len(pages), 1)
            self.assertIn("தமிழ்", pages[0].extract_text())

    def test_unsupported_glyph(self):
        self.assertEqual(
            self.c.post(
                "/api/v1/pdf", json={"sections": {"Personal": "😀"}}
            ).status_code,
            400,
        )

    def test_provider_timeout_recovery(self):
        import services, json

        response = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {"answer": "Score: 71/100. Test contract only."}
                                )
                            }
                        ]
                    }
                }
            ]
        }
        with patch.dict("os.environ", GEMINI_API_KEY="unit-test"), patch(
            "services.time.sleep"
        ), patch(
            "services.urlopen",
            side_effect=[TimeoutError(), BytesIO(json.dumps(response).encode())],
        ) as transport:
            self.assertTrue(
                services.generate("feedback", "Test")["answer"].startswith("Score:")
            )
            self.assertEqual(transport.call_count, 2)

    def test_provider_timeout_bound(self):
        import services

        with patch.dict("os.environ", GEMINI_API_KEY="unit-test"), patch(
            "services.time.sleep"
        ), patch("services.urlopen", side_effect=TimeoutError()) as transport:
            with self.assertRaisesRegex(RuntimeError, "did not respond"):
                services.generate("chat", "Test")
            self.assertEqual(transport.call_count, 3)

    def test_provider_quota(self):
        with patch("app.cloud", side_effect=[self.subject, True, None]), patch(
            "app.generate", side_effect=RuntimeError("Gemini returned HTTP 429")
        ):
            r = self.c.post(
                "/api/v1/ai",
                json={"task": "chat", "data": "Resume advice"},
                headers=self.h,
            )
            self.assertEqual(r.status_code, 429)
            self.assertIn("provider quota", r.json["error"])

    def test_cross_origin_without_bearer(self):
        for path in ("document", "admin", "ai"):
            r = self.c.post(
                "/api/v1/" + path,
                json={},
                headers={"Origin": "https://example.invalid"},
            )
            self.assertEqual(r.status_code, 401)
            self.assertNotIn("Access-Control-Allow-Origin", r.headers)
            self.assertIn("no-store", r.headers["Cache-Control"])

    def test_policy_headers(self):
        r = self.c.get("/")
        self.assertIn("script-src 'self'", r.headers["Content-Security-Policy"])
        self.assertEqual(r.headers["X-Frame-Options"], "DENY")
        self.assertNotIn(b"GEMINI_API_KEY", r.data)
