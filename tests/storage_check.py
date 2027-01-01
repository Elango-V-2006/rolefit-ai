"""Exercise private storage with two existing, verified disposable QA accounts.
Point RESUMIND_TEST_DIR outside Git at files 0 and 1 (email/password JSON).
No tokens or document contents are printed.
"""

import os, json, re, time, uuid, urllib.request as http
from urllib.error import HTTPError
from pathlib import Path

root = Path(os.environ["RESUMIND_TEST_DIR"])
site = "https://resumind-ai-elango.vercel.app"
base = "https://bfvjocccfmpdzitnpbvx.supabase.co"
key = re.search('data-key="([^"]+)"', http.urlopen(site).read().decode())[1]


def call(path, token="", data=None, method=None, mime="application/json"):
    headers = {"apikey": key, "Content-Type": mime, "Cache-Control": "no-store"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if isinstance(data, dict):
        data = json.dumps(data).encode()
    try:
        with http.urlopen(
            http.Request(base + path, data, headers, method=method), timeout=45
        ) as res:
            return res.status, res.read()
    except HTTPError as err:
        return err.code, b""


def login(index):
    code, body = call(
        "/auth/v1/token?grant_type=password",
        data=json.loads((root / str(index)).read_text()),
    )
    assert code == 200
    return json.loads(body)


if __name__ == "__main__":
    a, b = login(0), login(1)
    assert a["user"]["id"] != b["user"]["id"]
    owner, other = a["access_token"], b["access_token"]
    for ext, mime in [
        ("pdf", "application/pdf"),
        (
            "docx",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ),
    ]:
        fid = a["user"]["id"] + "/" + str(uuid.uuid4()) + "." + ext
        path = "/storage/v1/object/resumes/" + fid
        raw = (root / ("example." + ext)).read_bytes()
        assert call(path, owner, raw, mime=mime)[0] == 200
        try:
            assert call(path, owner)[1] == raw
            for token in ["", other]:
                assert call(path + "?download=" + uuid.uuid4().hex, token)[0] in (
                    400,
                    401,
                    403,
                    404,
                )
            assert call(path, other, raw, "PUT", mime)[0] in (400, 401, 403, 404)
            status, body = call(
                "/storage/v1/object/sign/resumes/" + fid, owner, {"expiresIn": 8}
            )
            assert status == 200
            signed = "/storage/v1" + json.loads(body)["signedURL"]
            assert call(signed)[1] == raw
            time.sleep(10)
            assert call(signed + "&request=" + uuid.uuid4().hex)[0] in (
                400,
                401,
                403,
                404,
            )
        finally:
            assert (
                call(
                    "/storage/v1/object/resumes", owner, {"prefixes": [fid]}, "DELETE"
                )[0]
                == 200
            )
        assert call(path + "?download=removed", owner)[0] in (400, 401, 403, 404)
        print(ext, "checks complete")
