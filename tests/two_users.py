"""Explicit hosted test. Only disposable, confirmed RESUMIND identities may be used."""

from concurrent.futures import ThreadPoolExecutor
from storage_check import call, login, site, root, json, uuid, http, HTTPError


def check(owner, other):
    token, stranger = owner["access_token"], other["access_token"]
    uid = owner["user"]["id"]
    rid = str(uuid.uuid4())
    path = uid + "/" + rid + ".pdf"
    raw = (root / "example.pdf").read_bytes()
    route = "/storage/v1/object/resumes/" + path
    assert call(route, token, raw, mime="application/pdf")[0] == 200
    rows = {
        "resumes": {"title": "QA document", "object_path": path},
        "resume_analyses": {"resumes_id": rid, "score": 67},
        "career_conversations": {"title": "QA thread"},
        "career_messages": {"career_conversations_id": rid, "body": "QA message"},
        "interview_sessions": {"resumes_id": rid},
        "job_applications": {
            "created_at": "2001-01-01T00:00:00Z",
            "title": "QA job",
            "company": "Synthetic",
            "status": "Applied",
        },
    }

    def document(t):
        req = http.Request(
            site + "/api/v1/document",
            json.dumps({"id": rid}).encode(),
            {"Authorization": "Bearer " + t, "Content-Type": "application/json"},
        )
        try:
            with http.urlopen(req, timeout=40) as r:
                return r.status, r.read()
        except HTTPError as e:
            return e.code, b""

    def rest(table, t=token, data=None, method=None):
        suffix = "" if method == "POST" else "?id=eq." + rid
        return call("/rest/v1/" + table + suffix, t, data, method)

    def verify(table):
        status, result = rest(table)
        assert status == 200 and len(json.loads(result)) == 1, table
        assert rest(table, stranger) == (200, b"[]"), table

    try:
        for table, row in rows.items():
            assert rest(table, token, dict(row, id=rid), "POST")[0] == 201, table
        with ThreadPoolExecutor(max_workers=3) as workers:
            list(workers.map(verify, rows))
        assert document(token) == (200, raw)
        assert document(stranger)[0] == 404
        assert call(route, stranger, raw, "PUT", "application/pdf")[0] in (
            400,
            401,
            403,
            404,
        )
        assert rest("job_applications", stranger, {"title": "Other"}, "PATCH")[0] == 204
        assert rest("job_applications", stranger, None, "DELETE")[0] == 204
        assert json.loads(rest("job_applications")[1])[0]["title"] == "QA job"
        assert rest("resumes", token, {"deleting": True}, "PATCH")[0] == 204
        status = document(token)[0]
        assert status == 404, status
    finally:
        assert (
            call("/storage/v1/object/resumes", token, {"prefixes": [path]}, "DELETE")[0]
            == 200
        )
        for table in ("job_applications", "career_conversations", "resumes"):
            assert rest(table, token, None, "DELETE")[0] == 204
    status = document(token)[0]
    assert status == 404, status
    print("Owner lifecycle and second-user denials passed", flush=True)


if __name__ == "__main__":
    a, b = login(0), login(1)
    assert a["user"]["id"] != b["user"]["id"]
    assert all(x["user"]["app_metadata"].get("role") != "admin" for x in [a, b])
    with ThreadPoolExecutor(max_workers=2) as workers:
        list(workers.map(check, [a, b], [b, a]))
