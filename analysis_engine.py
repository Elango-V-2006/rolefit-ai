import re
from io import BytesIO
from zipfile import ZipFile
from pypdf import PdfReader
from docx import Document

SKILLS = [
    "python",
    "java",
    "javascript",
    "typescript",
    "c++",
    "c#",
    "c",
    "react",
    "next.js",
    "node.js",
    "express",
    "html",
    "css",
    "sql",
    "postgresql",
    "mysql",
    "mongodb",
    "redis",
    "git",
    "github",
    "docker",
    "kubernetes",
    "aws",
    "azure",
    "gcp",
    "linux",
    "flask",
    "django",
    "fastapi",
    "spring boot",
    "rest api",
    "graphql",
    "machine learning",
    "deep learning",
    "natural language processing",
    "data analysis",
    "pandas",
    "numpy",
    "tensorflow",
    "pytorch",
    "scikit-learn",
    "power bi",
    "tableau",
    "excel",
    "figma",
    "agile",
    "testing",
    "communication",
    "leadership",
    "problem solving",
    "embedded c",
    "verilog",
    "vhdl",
    "matlab",
    "arduino",
    "raspberry pi",
    "pcb",
    "vlsi",
    "fpga",
    "iot",
    "uart",
    "spi",
    "i2c",
    "rtos",
    "cadence",
    "solidworks",
    "angular",
    "vue",
    "rust",
    "golang",
    "ruby",
    "php",
    "kotlin",
    "swift",
    "jira",
    "jenkins",
    "ci/cd",
    "tailwind css",
    "selenium",
    "powerpoint",
    "accounting",
    "sales",
    "seo",
    "digital marketing",
]
ALIASES = {
    "js": "javascript",
    "nodejs": "node.js",
    "node": "node.js",
    "postgres": "postgresql",
    "ml": "machine learning",
    "nlp": "natural language processing",
    "restful api": "rest api",
    "react.js": "react",
    "reactjs": "react",
    "rest apis": "rest api",
    "restful apis": "rest api",
    "k8s": "kubernetes",
}


def contains(text, term):
    return bool(re.search(r"(?<![\w+#])" + re.escape(term) + r"(?![\w+#])", text, re.I))


def find_skills(text):
    found = {skill for skill in SKILLS if contains(text, skill)}
    found.update(target for alias, target in ALIASES.items() if contains(text, alias))
    return sorted(found)


def extract(upload):
    name = upload.filename.lower()
    data = upload.read()
    if not data:
        raise ValueError("Your file is empty.")
    if name.endswith(".pdf"):
        if not data.startswith(b"%PDF-"):
            raise ValueError("Please upload a valid PDF file.")
        reader = PdfReader(BytesIO(data))
        if reader.is_encrypted:
            raise ValueError("Please upload an unlocked PDF.")
        if len(reader.pages) > 30:
            raise ValueError("Please upload a resume of 30 pages or less.")
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    if name.endswith(".docx"):
        with ZipFile(BytesIO(data)) as archive:
            if sum(f.file_size for f in archive.infolist()) > 24000000:
                raise ValueError("Document expands beyond the supported size.")
        doc = Document(BytesIO(data))
        return (
            "\n".join(p.text for p in doc.paragraphs)
            + "\n"
            + "\n".join(c.text for t in doc.tables for row in t.rows for c in row.cells)
        )
    if name.endswith(".txt"):
        return data.decode("utf-8-sig")
    raise ValueError("Please upload a PDF, DOCX or TXT file.")


def analyze(resume, job):
    resume_skills, job_skills = set(find_skills(resume)), set(find_skills(job))
    matched = sorted(resume_skills & job_skills)
    missing = sorted(job_skills - resume_skills)
    score = round(100 * len(matched) / len(job_skills)) if job_skills else None
    tips = []
    if missing:
        tips.append(
            "If you have experience with these skills, add concrete examples: "
            + ", ".join(missing[:5])
            + "."
        )
    if not re.search(
        r"\b\d+(?:\.\d+)?\s*(?:%|percent|users|hours|days|projects|clients)\b",
        resume,
        re.I,
    ):
        tips.append(
            "Add measurable outcomes where accurate, such as time saved or users supported."
        )
    if not re.search(r"\b(projects?|experience|education)\b", resume, re.I):
        tips.append(
            "Use clear section headings such as Projects, Experience and Education."
        )
    tips.append(
        "Tailor your project descriptions to the role. Only include skills and results you can honestly demonstrate."
    )
    questions = [
        f"Tell me about a project where you used {s}. What was your contribution?"
        for s in matched[:3]
    ]
    questions += [
        f"How would you approach learning or applying {s} in this role?"
        for s in missing[:2]
    ]
    if not questions:
        questions = [
            "Which project best demonstrates your fit for this role?",
            "Tell me about a technical challenge you solved and the result.",
        ]
    return {
        "score": score,
        "matched": matched,
        "missing": missing,
        "resume_skills": sorted(resume_skills),
        "tips": tips,
        "questions": questions,
    }


SKILLS += "esp32|stm32|microcontrollers|autocad|ansys|hvac|scada|plc|power systems|circuit design|robotics|manufacturing|quality control|simulink|financial modeling|auditing|budgeting|sap|marketing|crm|forecasting|customer service|nursing|patient care|clinical research|cpr|ehr|medical coding|teamwork|collaboration|mentoring|project management|negotiation|statistics|llm|terraform|jenkins|data visualization".split(
    "|"
)
ALIASES.update(
    {
        "amazon web services": "aws",
        "google cloud": "gcp",
        "problem-solving": "problem solving",
        "internet of things": "iot",
    }
)
HEAD = [
    "Personal",
    "Summary",
    "Education",
    "Skills",
    "Experience",
    "Projects",
    "Certifications",
    "Achievements",
    "Languages",
]


def sections(text):
    out = dict.fromkeys(HEAD, "")
    key = "Personal"
    for line in text.splitlines():
        m = re.match(
            r"^(?:(?:work|professional|technical|academic|soft|key|relevant) )?(summary|education|skills|experience|projects?|certifications?|achievements?|languages?|profile|awards|employment history)(?:\s*[:–-]\s*|$)(.*)",
            line.strip(),
            re.I,
        )
        if m:
            label = m[1].title()
            key = {
                "Profile": "Summary",
                "Awards": "Achievements",
                "Employment History": "Experience",
            }.get(label, label if label in HEAD else label + "s")
            line = m[2]
        out[key] += line + "\n"
    return {k: v.strip() for k, v in out.items()}


def report(text, job, weights=(35, 25, 15, 15, 10)):
    parts = sections(text)
    email = re.search(r"[\w.+-]+@[\w.-]+\.\w+", text)
    phone = re.search(r"\+?\d[\d ()-]{7,}\d", parts["Personal"])
    checks = [
        ("Email", email, "Add a reachable email."),
        (
            "Summary",
            8 <= len(parts["Summary"].split()) <= 80,
            "Write an 8–80 word summary connecting your background to the role.",
        ),
        ("Education", parts["Education"], "Label your qualifications under Education."),
        ("Skills", parts["Skills"], "Group tools and strengths under Skills."),
        (
            "Work or projects",
            parts["Experience"] or parts["Projects"],
            "Describe a role or project and your contribution.",
        ),
        (
            "Impact",
            re.search(r"\d+\s*(%|users|hours|days|units|clients|devices)", text, re.I),
            "Quantify an outcome when you can support it.",
        ),
        (
            "Action verbs",
            re.search(
                r"\b(built|designed|led|managed|developed|improved|reduced|created|analyzed|supported)\b",
                text,
                re.I,
            ),
            "Lead bullets with a specific action verb.",
        ),
        (
            "Proofreading",
            not re.search(r"\b(\w+)\s+\1\b|\b(teh|recieve|responsibile)\b", text, re.I),
            "Review repeated words and spelling.",
        ),
        (
            "Concise lines",
            all(len(l.split()) < 55 for l in text.splitlines()),
            "Break long paragraphs into short bullets.",
        ),
    ]
    evidence = {}
    for line in text.splitlines():
        if re.search(
            r"\b(no experience|never used|not familiar|without experience)", line, re.I
        ):
            continue
        for skill in find_skills(line):
            value = (
                0.5
                if re.search(
                    r"\b(learning|basic|beginner|exposure|introductory)\b", line, re.I
                )
                else 1
            )
            if value > evidence.get(skill, [0])[0]:
                evidence[skill] = [value, line.strip()[:400]]
    req = {}
    optional = False
    for line in re.split(r"\n|;|(?<=\.)\s+", job):
        if re.match(
            r"(required|preferred|bonus|must have|minimum|nice to have|responsibilities)",
            line.strip(),
            re.I,
        ):
            optional = bool(re.match("preferred|bonus|nice", line.strip(), re.I))
        for skill in find_skills(line):
            pref = optional or bool(re.search("preferred|optional|a plus", line, re.I))
            if skill not in req or not pref:
                req[skill] = pref
    rows = [
        dict(
            skill=k,
            preferred=p,
            value=evidence.get(k, [0])[0],
            line=evidence.get(k, [0, ""])[1],
        )
        for k, p in req.items()
    ]
    needed = [r for r in rows if not r["preferred"]] or rows

    def ratio(xs):
        return sum(xs) / len(xs) if xs else None

    def terms(s):
        return set(re.findall(r"[a-z]{4,}", s.lower())) - set(
            "with this that your will have working skills required years from about must experience preferred using team role looking degree".split()
        )

    words = sorted(terms(job))[:80]

    def overlap(s):
        hits = sorted(set(words) & terms(s))
        return (len(hits) / len(words) if words else None, ", ".join(hits))

    metrics = [
        (
            "Required skills",
            ratio([r["value"] for r in needed]),
            ", ".join(r["skill"] for r in needed if r["value"]),
        )
    ]
    for name in ["Experience", "Education", "Projects"]:
        src = parts[name]
        if name == "Education":
            degrees = [
                r"bachelor|b\.?tech|b\.e\b|bsc",
                r"master|m\.?tech|msc",
                r"mba",
                r"ph\.?d",
                r"diploma",
            ]
            targets = [d for d in degrees if re.search(d, job, re.I)]
            val = (
                float(any(re.search(d, src, re.I) for d in targets))
                if targets
                else None
            )
        else:
            val = (
                ratio(
                    [
                        (
                            evidence.get(r["skill"], [0])[0]
                            if r["skill"] in find_skills(src)
                            else 0
                        )
                        for r in needed
                    ]
                )
                if needed
                else overlap(src)[0]
            )
            if name == "Experience":
                years = lambda s: re.search(r"(\d+)\+?\s*(?:years|yrs)\b", s, re.I)
                if years(job) and int(years(job)[1]):
                    val = (
                        (val or 0)
                        + min(
                            1,
                            (
                                int(years(src)[1]) / int(years(job)[1])
                                if years(src)
                                else 0
                            ),
                        )
                    ) / 2
        metrics.append((name, val, src[:700]))
    metrics.append(("Keywords", *overlap(text)))
    total = sum(w for w, (_, v, _) in zip(weights, metrics) if v is not None)
    score = (
        round(sum(w * (v or 0) for w, (_, v, _) in zip(weights, metrics)) * 100 / total)
        if total
        else None
    )
    return dict(
        text=text,
        parts=parts,
        email=email[0] if email else "",
        phone=phone[0] if phone else "",
        quality=round(100 * sum(bool(c[1]) for c in checks) / len(checks)),
        strengths=[k for k, v, _ in checks if v],
        tips=[s for _, v, s in checks if not v],
        skills=evidence,
        rows=rows,
        score=score,
        metrics=[
            (k, w, round(v * 100) if v is not None else None, e)
            for w, (k, v, e) in zip(weights, metrics)
        ],
        questions=analyze(text, job)["questions"],
    )
