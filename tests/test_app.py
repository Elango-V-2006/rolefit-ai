import io
import unittest
from app import app, analyze

class AnalyzerTests(unittest.TestCase):
    def setUp(self): self.client = app.test_client()
    def test_matching_and_aliases(self):
        result = analyze('I built React and Python applications using postgres.', 'We need React, Python and PostgreSQL, plus Docker experience.')
        self.assertEqual(result['score'], 75)
        self.assertEqual(result['missing'], ['docker'])
    def test_no_recognized_job_skills(self):
        self.assertIsNone(analyze('A resume with some experience', 'An unusual job description')['score'])
    def test_upload_and_validation(self):
        response = self.client.post('/api/analyze', data={'file':(io.BytesIO(b'Python developer with several years of experience using Flask and Git.'),'resume.txt'),'job':'We are looking for a Python developer with Flask and Docker experience.'}, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 200)
        self.assertIn('docker', response.json['missing'])
        self.assertEqual(self.client.post('/api/analyze', data={'job':'short'}).status_code, 400)
    def test_no_key_ai(self):
        from unittest.mock import patch
        with patch.dict('os.environ', {}, clear=True):
            response = self.client.post('/api/analyze', data={'resume':'Python developer with many years of experience and projects.', 'job':'Looking for Python developer with projects and experience.', 'ai':'true'})
        self.assertEqual(response.status_code,400)
        self.assertIn('not configured',response.json['error'])

if __name__ == '__main__': unittest.main()
