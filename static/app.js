const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
const { url, key } = document.body.dataset,
  db = url && key && window.supabase ? supabase.createClient(url, key) : null;
let user,
  route,
  report,
  file,
  text = "",
  job = "",
  company = "",
  role = "",
  rid,
  parts = {},
  order = [],
  theme = "modern",
  jobs = [],
  historyRows = [],
  docs = [],
  versions = [],
  messages = [],
  sessions = [],
  question,
  proposal,
  filter = "",
  search = "",
  timer,
  editor = {},
  category = "Technical",
  thread;
const heads = [
    "Personal",
    "Summary",
    "Education",
    "Skills",
    "Experience",
    "Projects",
    "Certifications",
    "Achievements",
    "Languages",
  ],
  statuses = [
    "Interested",
    "Applied",
    "Assessment",
    "Interview scheduled",
    "Interview completed",
    "Offer received",
    "Rejected",
  ];
const pages = [
  "Dashboard",
  "Upload",
  "Analysis",
  "Match",
  "Gaps",
  "Builder",
  "Interview",
  "Tracker",
  "Assistant",
  "Profile",
  "Settings",
  "Admin",
];
const link = (id, label = id) =>
    '<a class="btn" href="#' + id + '">' + label + "</a>",
  button = (id, label, main = false) =>
    '<button type="button" data-act="' +
    id +
    '" class="' +
    (main ? "primary" : "") +
    '">' +
    esc(label) +
    "</button>",
  field = (id, label, value = "", type = "text") =>
    "<label>" +
    label +
    (type === "area"
      ? '<textarea rows="5" id="' + id + '">' + esc(value) + "</textarea>"
      : '<input id="' +
        id +
        '" type="' +
        type +
        '" value="' +
        esc(value) +
        '">') +
    "</label>",
  select = (id, opts, v) =>
    '<select aria-label="' +
    id +
    '" id="' +
    id +
    '">' +
    opts
      .map(
        (x) =>
          "<option " + (x === v ? "selected" : "") + ">" + esc(x) + "</option>",
      )
      .join("") +
    "</select>",
  card = (title, body) =>
    "<article><h3>" + esc(title) + "</h3>" + body + "</article>",
  p = (s) => "<p>" + esc(s) + "</p>",
  row = (...x) => '<div class="row">' + x.join("") + "</div>",
  bar = (n) =>
    '<div class="bar" style="width:' + Math.min(100, n) + '%"></div>',
  score = (n) => (n == null ? "—" : n + "%");
function note(s) {
  clearTimeout(timer);
  $("notice").textContent = s;
  timer = setTimeout(() => ($("notice").textContent = ""), 6500);
}
function ensure(ok, msg) {
  if (!ok) throw Error(msg);
}
async function checked(q) {
  const { data, error } = await q;
  if (error) throw Error(error.message);
  return data;
}
async function add(table, obj) {
  return checked(db.from(table).insert(obj).select().single());
}
async function refresh() {
  if (!user) return;
  const id = user.id;
  const data = await Promise.all(
    [
      "resumes",
      "resume_analyses",
      "job_applications",
      "resume_versions",
      "career_messages",
      "interview_answers",
    ].map((t) =>
      checked(db.from(t).select("*").order("created_at", { ascending: false })),
    ),
  );
  if (user?.id === id)
    [docs, historyRows, jobs, versions, messages, sessions] = data;
}
async function api(path, data) {
  const headers = {};
  if (user)
    headers.Authorization =
      "Bearer " + (await db.auth.getSession()).data.session?.access_token;
  if (!(data instanceof FormData)) headers["Content-Type"] = "application/json";
  const r = await fetch("/api/v1/" + path, {
    method: "POST",
    headers,
    body: data instanceof FormData ? data : JSON.stringify(data),
  });
  if (path === "export" && r.ok) return r.blob();
  const out = await r.json();
  ensure(r.ok, out.error || "Request failed");
  return out;
}
function go(id) {
  if (location.hash === "#" + id) render();
  else location.hash = id;
}
async function analyze(dest, upload = false) {
  const f = new FormData();
  f.set("resume", text);
  f.set("job", job);
  if (upload && file) f.set("file", file);
  const result = await api("analyze", f);
  report = result;
  text = result.text;
  parts = { ...result.parts };
  order = [...heads];
  proposal = null;
  question = null;
  rid = null;
  go(dest);
}
async function saveResume(body, title, original = false) {
  ensure(user, "Sign in to save privately.");
  ensure(body.trim(), "Add resume content first.");
  let path = null;
  if (original && file) {
    path =
      user.id +
      "/" +
      crypto.randomUUID() +
      "." +
      file.name.split(".").pop().toLowerCase();
    await checked(db.storage.from("resumes").upload(path, file));
  }
  const doc = await add("resumes", { body, title, object_path: path });
  rid = doc.id;
  return rid;
}
async function persist() {
  const resumes_id = await saveResume(
    text,
    file?.name || role || "Resume",
    true,
  );
  const a = await add("resume_analyses", {
    resumes_id,
    score: report.quality,
    payload: {
      role,
      company,
      job,
      match: report.score,
      skills: Object.keys(report.skills),
      missing: report.rows.filter((r) => r.value < 1).map((r) => r.skill),
    },
  });
  if (job) {
    const j = await add("job_descriptions", {
      body: job,
      title: role,
      company,
    });
    await add("job_match_results", {
      resume_analyses_id: a.id,
      job_descriptions_id: j.id,
      score: report.score,
      payload: { metrics: report.metrics, rows: report.rows },
    });
  }
  await refresh();
  note("Report saved privately.");
}
const consent =
  "<small>AI actions send selected content to Google Gemini. Remove sensitive details first. Review the response for errors.</small>";
async function ai(task, q) {
  ensure(user, "Sign in to use Gemini.");
  const context =
    task === "rewrite"
      ? ""
      : JSON.stringify({
          resume: text
            .replace(report?.parts.Personal || "", "")
            .slice(0, 14500),
          role,
          company,
          job: job.slice(0, 8000),
          recent:
            task === "chat"
              ? messages.slice(0, 3).map((m) => m.body.slice(0, 700))
              : [],
        });
  return (await api("ai", { task, data: context + "\n" + q.slice(0, 8500) }))
    .answer;
}
function dashboard() {
  const matches = historyRows
    .map((x) => x.payload.match)
    .filter((v) => typeof v === "number");
  const stats = {
    Resumes: docs.length,
    Analyses: historyRows.length,
    "Average quality": historyRows.length
      ? score(
          Math.round(
            historyRows.reduce((n, x) => n + x.score, 0) / historyRows.length,
          ),
        )
      : "—",
    "Best match": matches.length ? score(Math.max(...matches)) : "—",
    Submitted: jobs.filter((j) => j.status !== "Interested").length,
    "Interviews scheduled": jobs.filter((j) => j.status === statuses[3]).length,
  };
  return (
    "<section>" +
    Object.entries(stats)
      .map(([k, v]) => card(k, '<strong class="score">' + v + "</strong>"))
      .join("") +
    "</section>" +
    card(
      "Recent analyses · quality over time",
      historyRows
        .map(
          (a, i) =>
            button(
              "open:" + i,
              new Date(a.created_at).toLocaleDateString() +
                " · " +
                (a.payload.role || "Resume") +
                " · " +
                score(a.score),
            ) + bar(a.score),
        )
        .join("") || link("Upload", "Analyze your first resume"),
    ) +
    card(
      "Latest skills",
      p(historyRows[0]?.payload.skills?.join(", ") || "No saved evidence yet") +
        p(
          "To review · " + (historyRows[0]?.payload.missing?.join(", ") || "—"),
        ),
    ) +
    card(
      "Saved documents",
      docs.map((d, i) => button("doc:" + i, d.title)).join("") ||
        p("Your private documents will appear here."),
    )
  );
}
function matches() {
  if (!report) return link("Upload", "Add your resume");
  return (
    card(
      "Evidence match",
      '<strong class="score">' +
        score(report.score) +
        "</strong>" +
        p(
          "Weights apply to assessable categories only. Skills count once, introductory mentions count half. Experience and projects measure skill overlap in those sections. Explicit year requirements share the experience weight equally. Education checks degree labels. Keywords compare up to 80 distinct longer words.",
        ) +
        report.metrics
          .map(
            ([name, w, v, e]) =>
              "<details><summary>" +
              name +
              " · weight " +
              w +
              "% · " +
              score(v) +
              "</summary>" +
              p(e || "No section evidence") +
              "</details>" +
              bar(v || 0),
          )
          .join(""),
    ) +
    card(
      "Skill evidence",
      report.rows
        .map(
          (r) =>
            "<strong>" +
            esc(r.skill) +
            " · " +
            (r.preferred ? "Preferred" : "Required") +
            " · " +
            (r.value === 1
              ? "Mentioned"
              : r.value
                ? "Partial"
                : "Unconfirmed") +
            "</strong>" +
            p(
              r.line ||
                "No supporting line found. Add a truthful example if relevant.",
            ),
        )
        .join("") || p("No recognized skill requirements."),
    ) +
    row(
      link("Gaps", "Learning plan"),
      button("save", "Save report"),
      link("Interview"),
    )
  );
}
function paper() {
  return order
    .filter((k) => parts[k]?.trim())
    .map(
      (k) =>
        (k === "Personal" ? "" : "<h3>" + k + "</h3>") + esc(parts[k]) + "\n",
    )
    .join("");
}
function builder() {
  return (
    '<section><article class="noPrint">' +
    select("theme", ["modern", "classic", "compact"], theme) +
    order
      .map(
        (k, i) =>
          '<div draggable="true" data-pos="' +
          i +
          '">' +
          field("part" + i, k, parts[k], "area") +
          row(
            i ? button("up:" + i, "↑ Move up") : "",
            k !== "Personal" ? button("rewrite:" + i, "Suggest edit") : "",
          ) +
          "</div>",
      )
      .join("") +
    consent +
    '</article><div class="stack" style="position:sticky;top:12px"><div class="noPrint stack">' +
    field("version", "Version name", "Resume " + (versions.length + 1)) +
    row(
      button("version", "Save version"),
      button("print", "Print / PDF"),
      button("word", "DOCX"),
      button("use", "Analyze draft"),
    ) +
    versions.map((v, i) => button("restore:" + i, v.title)).join("") +
    '</div><div class="paper ' +
    theme +
    '" id="paper">' +
    paper() +
    "</div></div></section>"
  );
}
function listed() {
  return (
    jobs
      .map((j, i) =>
        (filter && filter !== j.status) ||
        !(j.company + " " + j.title)
          .toLowerCase()
          .includes(search.toLowerCase())
          ? ""
          : card(
              j.company + " · " + j.title,
              p(j.status + " · " + (j.applied || "Undated")) +
                p(j.notes) +
                row(
                  button("edit:" + i, "Edit"),
                  button("remove:" + i, "Delete"),
                  button("compare:" + i, "Compare"),
                ),
            ),
      )
      .join("") || p("No applications here yet.")
  );
}
function tracker() {
  return (
    '<section><div class="stack">' +
    card(
      "Application details",
      field("co", "Company", editor.company) +
        field("titleField", "Role", editor.title) +
        select("status", statuses, editor.status) +
        field("description", "Job description", editor.description, "area") +
        field("applied", "Application date", editor.applied, "date") +
        field(
          "date",
          "Interview (local time)",
          editor.interview
            ? new Date(
                new Date(editor.interview).getTime() -
                  new Date(editor.interview).getTimezoneOffset() * 60000,
              )
                .toISOString()
                .slice(0, 16)
            : "",
          "datetime-local",
        ) +
        field("notes", "Notes", editor.notes, "area") +
        row(
          button(
            "storeJob",
            editor.id ? "Update application" : "Add application",
            true,
          ),
          button("new", "Clear"),
        ),
    ) +
    '</div><div class="stack">' +
    card(
      "Pipeline",
      statuses
        .map((s) => {
          let n = jobs.filter((j) => j.status === s).length;
          return (
            button("filter:" + statuses.indexOf(s), s + " · " + n) +
            bar((n * 100) / (jobs.length || 1))
          );
        })
        .join(""),
    ) +
    field("search", "Search companies or roles", search) +
    select("filter", ["All", ...statuses], filter) +
    '<div id="listed" class="stack">' +
    listed() +
    "</div></div></section>"
  );
}
function content() {
  if (["Login", "Sign-up", "Forgot", "Reset"].includes(route))
    return (
      '<form id="auth" style="max-width:480px">' +
      (route === "Reset" ? "" : field("email", "Email", "", "email")) +
      (route === "Forgot"
        ? ""
        : field(
            "password",
            "Password · at least 8 characters",
            "",
            "password",
          )) +
      '<button class="primary">' +
      ({ Forgot: "Send recovery email", Reset: "Change password" }[route] ||
        route) +
      "</button>" +
      row(link("Login"), link("Sign-up"), link("Forgot", "Forgot password?")) +
      "</form>"
    );
  if (
    !user &&
    [
      "Dashboard",
      "Tracker",
      "Profile",
      "Settings",
      "Assistant",
      "Admin",
    ].includes(route)
  )
    return card(
      "Private workspace",
      p("Sign in to access your saved information.") +
        row(link("Login"), link("Sign-up")),
    );
  switch (route) {
    case "Dashboard":
      return dashboard();
    case "Upload":
      return card(
        "Import your resume",
        '<label>PDF, DOCX or TXT · 4 MB maximum<input type="file" id="file" accept=".pdf,.docx,.txt"></label>' +
          p(
            "Files are processed on the server. Choose Save report to keep a private copy.",
          ) +
          field("resume", "Or paste your resume", text, "area") +
          row(
            button("analyze", "Analyze resume", true),
            button("sample", "Try example"),
            button("clear", "Clear"),
          ),
      );
    case "Analysis":
      return !report
        ? link("Upload", "Upload resume")
        : row(
            link("Match", "Compare a job"),
            link("Builder", "Edit resume"),
            button("save", "Save report"),
          ) +
            "<section>" +
            card(
              "ATS readability estimate",
              '<strong class="score">' +
                report.quality +
                "%</strong>" +
                bar(report.quality) +
                p(
                  "Nine equally weighted text checks. Actual screening software may differ.",
                ) +
                p("Passed · " + report.strengths.join(", ")) +
                report.tips.map(p).join("") +
                consent +
                button("review", "Ask Gemini for a review") +
                '<p id="review"></p>',
            ) +
            card(
              "Extracted information",
              p(report.email + " " + report.phone) +
                p(
                  "Recognized terms · " + Object.keys(report.skills).join(", "),
                ) +
                Object.entries(report.parts)
                  .map(
                    ([k, v]) =>
                      "<details><summary>" +
                      k +
                      "</summary>" +
                      p(v || "No labeled section") +
                      "</details>",
                  )
                  .join(""),
            ) +
            "</section>";
    case "Match":
      return (
        '<section><div class="stack">' +
        card(
          "Target job",
          field("company", "Company", company) +
            field("role", "Job title", role) +
            field("job", "Job description", job, "area") +
            '<strong id="live" aria-live="polite"></strong>' +
            button("match", "Calculate match", true) +
            link("Upload", "Change resume"),
        ) +
        '</div><div class="stack">' +
        (job
          ? matches()
          : p("Paste the full job requirements to see your breakdown.")) +
        "</div></section>"
      );
    case "Gaps":
      return report && job
        ? card(
            "Learning priorities",
            p("Evidence found · " + Object.keys(report.skills).join(", ")) +
              p("An absent term does not establish a lack of skill.") +
              report.rows
                .filter((r) => r.value < 1)
                .sort((a, b) => a.preferred - b.preferred || a.value - b.value)
                .map(
                  (r, i) =>
                    "<details><summary>Step " +
                    (i + 1) +
                    " · " +
                    esc(r.skill) +
                    " · " +
                    (r.preferred
                      ? "Optional"
                      : r.value
                        ? "Practice"
                        : "High priority") +
                    "</summary>" +
                    p(
                      "Review fundamentals, then " +
                        (/pcb|arduino|esp32|embedded|uart|fpga/.test(r.skill)
                          ? "prototype a sensor logger"
                          : /excel|accounting|forecast|finance/.test(r.skill)
                            ? "build a budget variance report"
                            : "create a small case study for " +
                              (role || "this role")) +
                        " using " +
                        r.skill +
                        ". Document one decision, a test and its outcome.",
                    ) +
                    '<a href="https://www.coursera.org/search?query=' +
                    encodeURIComponent(r.skill) +
                    '">Explore courses ↗</a></details>',
                )
                .join(""),
          )
        : link("Match", "Compare a job first");
    case "Builder":
      return builder();
    case "Tracker":
      return tracker();
    case "Interview":
      return (
        card(
          "Mock interview",
          p(role + " " + company) +
            select(
              "category",
              [
                "Technical",
                "HR",
                "Behavioral",
                "Project-based",
                "Scenario-based",
                "Role-specific",
              ],
              category,
            ) +
            consent +
            button("ask", "Generate question", true) +
            (question
              ? p(question.question) +
                field("answer", "Your answer", "", "area") +
                button("feedback", "Evaluate answer")
              : "") +
            (report
              ? "<details><summary>Practice prompts without AI</summary>" +
                report.questions.map(p).join("") +
                "</details>"
              : ""),
        ) +
        card(
          "Interview history",
          sessions
            .map(
              (s) =>
                p(s.payload.question) + p(s.answer) + p(s.payload.feedback),
            )
            .join("") || p("No completed answers yet."),
        )
      );
    case "Assistant":
      return card(
        "Career conversation",
        p(
          "Ask about your current resume, job or next project. Recent replies are included for context.",
        ) +
          consent +
          messages
            .slice()
            .reverse()
            .map((m) => p(m.body))
            .join("") +
          field("prompt", "Your question", "", "area") +
          button("send", "Send", true),
      );
    case "Profile":
      return card(
        "Your profile",
        p(user.email) +
          field("name", "Display name", user.user_metadata.name) +
          button("profile", "Save name") +
          link("Settings"),
      );
    case "Settings":
      return card(
        "Account controls",
        link("Reset", "Change password") +
          button("logout", "Sign out") +
          button("delete", "Delete account permanently"),
      );
    case "Admin":
      return user.app_metadata.role === "admin"
        ? card(
            "Platform metrics",
            button("stats", "Load statistics") +
              button("on", "Enable AI") +
              button("off", "Pause AI") +
              '<p id="stats"></p>',
          )
        : p("Administrator access required.");
    default:
      return link("Home", "Return home");
  }
}
function render() {
  route = location.hash.slice(1) || "Home";
  $("hero").hidden = route !== "Home";
  $("space").hidden = route === "Home";
  $("account").innerHTML = user
    ? row(link("Dashboard"), button("logout", "Sign out"))
    : row(link("Login", "Log in"), link("Sign-up", "Sign up"));
  $("mode").textContent = user
    ? "Private workspace"
    : "Guest · sign in to save";
  $("nav").innerHTML = pages
    .filter((k) => k !== "Admin" || user?.app_metadata.role === "admin")
    .map(
      (k, i) =>
        '<a class="' +
        (route === k ? "active" : "") +
        '" href="#' +
        k +
        '">' +
        ["◫", "⇧", "▥", "◎", "◇", "✎", "◉", "▤", "✦", "○", "⚙", "◆"][i] +
        " &nbsp; " +
        ({ Gaps: "Skill gaps", Match: "Job match", Builder: "Resume builder" }[
          k
        ] || k) +
        "</a>",
    )
    .join("");
  $("title").textContent =
    {
      Forgot: "Recover password",
      Reset: "New password",
      Gaps: "Skill gaps",
      Match: "Job match",
      Builder: "Resume builder",
      "Sign-up": "Create account",
    }[route] || route;
  $("view").innerHTML = content();
}
async function act(code) {
  const [op, index] = code.split(":"),
    i = Number(index),
    v = (id) => $(id).value.trim();
  switch (op) {
    case "clear":
      text = job = company = role = "";
      report = file = rid = question = null;
      parts = {};
      order = [...heads];
      render();
      break;
    case "sample":
      text =
        "Sample Candidate\nsample@example.org\nSummary\nEngineering student building sensor tools for campus energy monitoring.\nSkills\nPython, Arduino, SQL\nEducation\nBachelor of Engineering\nProjects\nBuilt an Arduino sensor logger in Python for 12 devices.";
      job =
        "Required: Arduino, Python and PCB design.\nPreferred: SQL.\nBachelor degree";
      role = "Embedded engineer";
      file = null;
      await analyze("Analysis");
      break;
    case "analyze":
      text = v("resume");
      await analyze("Analysis", true);
      break;
    case "match":
      ensure(text, "Add your resume first.");
      job = v("job");
      role = v("role");
      company = v("company");
      ensure(job, "Paste a job description.");
      await analyze("Match");
      break;
    case "save":
      await persist();
      break;
    case "review":
      $("review").textContent = await ai("review", "Review my resume.");
      break;
    case "doc":
    case "open": {
      let a = op === "open" ? historyRows[i] : null,
        d = a ? docs.find((x) => x.id === a.resumes_id) : docs[i];
      file = null;
      text = d.body;
      job = a?.payload.job || "";
      company = a?.payload.company || "";
      role = a?.payload.role || "";
      await analyze("Analysis");
      rid = d.id;
      break;
    }
    case "up":
      move(i, i - 1);
      break;
    case "rewrite": {
      let k = order[i],
        before = parts[k];
      ensure(before, "Write a passage first.");
      let after = await ai("rewrite", before);
      ensure(before === parts[k], "Passage changed. Retry.");
      proposal = { k, before, after };
      $("view").insertAdjacentHTML(
        "afterbegin",
        card(
          "Review facts before applying",
          "<section>" +
            p(before) +
            p(after) +
            "</section>" +
            row(button("approve", "Apply edit"), button("discard", "Discard")),
        ),
      );
      scrollTo(0, 0);
      break;
    }
    case "approve":
      ensure(parts[proposal.k] === proposal.before, "Text changed. Retry.");
      parts[proposal.k] = proposal.after;
      render();
      break;
    case "discard":
      render();
      break;
    case "version": {
      let body = draft();
      if (!rid) await saveResume(body, v("version"));
      await add("resume_versions", {
        resumes_id: rid,
        title: v("version"),
        payload: { parts, order, theme },
      });
      await refresh();
      render();
      note("Version saved");
      break;
    }
    case "restore": {
      let x = versions[i];
      parts = { ...x.payload.parts };
      order = x.payload.order.filter((k) => heads.includes(k));
      theme = ["modern", "classic", "compact"].includes(x.payload.theme)
        ? x.payload.theme
        : "modern";
      rid = x.resumes_id;
      render();
      break;
    }
    case "use":
      file = null;
      text = draft();
      await analyze("Analysis");
      break;
    case "print":
      window.print();
      break;
    case "word": {
      let b = await api(
          "export",
          Object.fromEntries(order.map((k) => [k, parts[k] || ""])),
        ),
        a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = "Resume.docx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      break;
    }
    case "new":
      editor = {};
      render();
      break;
    case "edit":
      editor = jobs[i];
      render();
      scrollTo(0, 0);
      break;
    case "remove":
      if (confirm("Delete application?")) {
        await checked(
          db.from("job_applications").delete().eq("id", jobs[i].id),
        );
        editor = {};
        await refresh();
        render();
      }
      break;
    case "compare":
      ({ company, description: job, title: role } = jobs[i]);
      if (text) await analyze("Match");
      else go("Upload");
      break;
    case "filter":
      filter = statuses[i];
      render();
      break;
    case "storeJob":
      ensure(v("co") && v("titleField"), "Enter company and role.");
      await checked(
        db.from("job_applications").upsert({
          id: editor.id,
          company: v("co"),
          title: v("titleField"),
          description: v("description"),
          applied: v("applied") || null,
          interview: v("date") ? new Date(v("date")).toISOString() : null,
          status: v("status"),
          notes: v("notes"),
        }),
      );
      editor = {};
      filter = search = "";
      await refresh();
      render();
      break;
    case "ask": {
      ensure(text, "Analyze a resume first.");
      category = v("category");
      const q = await ai("question", category);
      if (!rid) await saveResume(text, "Interview resume");
      question = await add("interview_questions", {
        resumes_id: rid,
        question: q,
        payload: { category },
      });
      render();
      break;
    }
    case "feedback": {
      const answer = v("answer");
      ensure(answer, "Enter your answer.");
      const feedback = await ai(
        "feedback",
        question.question + "\nAnswer: " + answer,
      );
      const s = await add("interview_sessions", {
        resumes_id: question.resumes_id,
      });
      await add("interview_answers", {
        interview_sessions_id: s.id,
        interview_questions_id: question.id,
        answer,
        payload: { question: question.question, feedback },
      });
      question = null;
      await refresh();
      render();
      break;
    }
    case "send": {
      let q = v("prompt");
      ensure(q, "Enter a question.");
      const answer = await ai("chat", q);
      thread =
        thread ||
        messages[0]?.career_conversations_id ||
        (await add("career_conversations", { title: "Career coaching" })).id;
      await add("career_messages", {
        career_conversations_id: thread,
        body: "You · " + q + "\n\nGemini · " + answer,
      });
      await refresh();
      render();
      break;
    }
    case "profile":
      await checked(db.auth.updateUser({ data: { name: v("name") } }));
      await checked(
        db
          .from("profiles")
          .upsert(
            { user_id: user.id, display_name: v("name") },
            { onConflict: "user_id" },
          ),
      );
      note("Profile saved");
      break;
    case "stats":
    case "on":
    case "off":
      $("stats").textContent = JSON.stringify(
        {
          ...(await api(
            "admin",
            op === "stats" ? {} : { enabled: op === "on" },
          )),
          ...(await (await fetch("/api/v1/health")).json()),
        },
        null,
        2,
      );
      break;
    case "delete":
      if (
        prompt(
          "Type DELETE to permanently remove all files and your account.",
        ) !== "DELETE"
      )
        return;
      for (;;) {
        const bucket = db.storage.from("resumes"),
          files = await checked(bucket.list(user.id));
        if (!files.length) break;
        await checked(bucket.remove(files.map((f) => user.id + "/" + f.name)));
      }
      await checked(db.rpc("remove_account"));
      await db.auth.signOut({ scope: "local" });
      location.replace("/");
      break;
    case "logout":
      await checked(db.auth.signOut());
      location.replace("/");
      break;
  }
}
function draft() {
  return order
    .filter((k) => parts[k])
    .map((k) => (k === "Personal" ? "" : k + "\n") + parts[k])
    .join("\n");
}
function move(i, j) {
  order.splice(j, 0, order.splice(i, 1)[0]);
  render();
}
let drag;
document.ondragstart = (e) =>
  (drag = e.target.closest("[data-pos]")?.dataset.pos);
document.ondragover = (e) => e.preventDefault();
document.ondrop = (e) => {
  e.preventDefault();
  let pos = e.target.closest("[data-pos]")?.dataset.pos;
  if (pos != null && drag != null) move(+drag, +pos);
  drag = null;
};
const vocab = Object.entries(JSON.parse(document.body.dataset.terms)).map(
  ([k, v]) => [
    new RegExp(
      "(?<![a-z0-9_+#])" + k.replace(/[.+]/g, "\\$&") + "(?![a-z0-9_+#])",
      "i",
    ),
    v,
  ],
);
document.oninput = (e) => {
  if (e.target.id === "job" && report) {
    const terms = [
      ...new Set(
        vocab.filter(([re]) => re.test(e.target.value)).map(([, v]) => v),
      ),
    ];
    const n = terms.filter((v) => report.skills[v]).length;
    $("live").textContent = terms.length
      ? "Live skill overlap · " +
        n +
        " / " +
        terms.length +
        " (" +
        Math.round((n * 100) / terms.length) +
        "%). Recalculate for weighted results."
      : "";
  }
  let { id, value } = e.target;
  if (id.startsWith("part")) {
    parts[order[+id.slice(4)]] = value;
    $("paper").innerHTML = paper();
  }
  if (id === "theme") {
    theme = value;
    $("paper").className = "paper " + value;
  }
  if (id === "filter" || id === "search") {
    search = $("search").value;
    filter = $("filter").value === "All" ? "" : $("filter").value;
    $("listed").innerHTML = listed();
  }
  if (id === "file") file = e.target.files[0];
  if (id === "resume") {
    file = null;
    $("file").value = "";
  }
};
document.onclick = async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  b.disabled = true;
  try {
    await act(b.dataset.act);
  } catch (err) {
    note(err.message);
  } finally {
    b.disabled = false;
  }
};
document.onsubmit = async (e) => {
  e.preventDefault();
  try {
    ensure(db, "Account service unavailable. Check your connection.");
    let email = $("email")?.value.trim(),
      password = $("password")?.value;
    ensure(!password || password.length >= 8, "Use at least eight characters.");
    if (route === "Forgot") {
      await checked(
        db.auth.resetPasswordForEmail(email, { redirectTo: location.origin }),
      );
      note("Check your email for a recovery link.");
      return;
    }
    if (route === "Reset") await checked(db.auth.updateUser({ password }));
    if (route === "Sign-up") {
      await checked(
        db.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: location.origin },
        }),
      );
      note("Check your inbox to verify your email.");
      return;
    }
    if (route === "Login")
      await checked(db.auth.signInWithPassword({ email, password }));
    await refresh();
    go("Dashboard");
  } catch (err) {
    note(err.message);
  }
};
onhashchange = () => {
  render();
  scrollTo(0, 0);
};
order = [...heads];
render();
db?.auth.onAuthStateChange((event, session) => {
  if (user && user.id !== session?.user.id) {
    location.replace("/");
    return;
  }
  user = session?.user;
  if (user)
    $("account").innerHTML = row(
      link("Dashboard"),
      button("logout", "Sign out"),
    );
  if (event === "PASSWORD_RECOVERY") go("Reset");
  if (
    event === "INITIAL_SESSION" ||
    (event === "SIGNED_IN" && route === "Login")
  )
    setTimeout(async () => {
      try {
        await refresh();
        if (
          user &&
          !["Upload", "Builder", "Match", "Login", "Sign-up", "Reset"].includes(
            route,
          )
        )
          render();
      } catch (e) {
        note(e.message);
      }
    }, 0);
});
