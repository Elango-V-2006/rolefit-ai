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
let threads = [],
  attempts = [],
  prompts = [],
  difficulty = "Intermediate",
  sortBy = "Newest",
  period = "All time",
  draftTimer,
  accounts = [],
  draftQueue = Promise.resolve();
function selected() {
  return messages.filter((m) => m.career_conversations_id === thread);
}
function accountFiles(d, i) {
  return card(
    d.title,
    p(
      new Date(d.created_at).toLocaleDateString() +
        " · " +
        (d.object_path ? (d.payload?.size || "—") + " bytes" : "Text"),
    ) +
      row(
        button("doc:" + i, "Open"),
        d.object_path ? button("download:" + i, "Download") : "",
        button("erase:" + i, "Delete"),
      ) +
      '<label>Replace file<input type="file" data-replace="' +
      i +
      '" accept=".pdf,.docx,.txt"></label>',
  );
}
async function uploadPrivate(f) {
  const ext = f.name.split(".").pop().toLowerCase(),
    path = user.id + "/" + crypto.randomUUID() + "." + ext;
  const token = (await db.auth.getSession()).data.session?.access_token;
  ensure(token, "Please sign in again.");
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", url + "/storage/v1/object/resumes/" + path);
    x.setRequestHeader("apikey", key);
    x.setRequestHeader("Authorization", "Bearer " + token);
    x.setRequestHeader(
      "Content-Type",
      {
        pdf: "application/pdf",
        txt: "text/plain",
        docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }[ext],
    );
    x.setRequestHeader("Cache-Control", "no-store");
    x.upload.onprogress = (e) => {
      if (e.lengthComputable)
        note("Uploading · " + Math.round((100 * e.loaded) / e.total) + "%");
    };
    x.timeout = 60000;
    x.onload = () =>
      x.status >= 200 && x.status < 300
        ? resolve()
        : reject(Error("Private upload failed. Retry."));
    x.onerror = x.ontimeout = () =>
      reject(Error("Network error. Check connection and retry."));
    x.send(f);
  });
  return path;
}
async function removeFile(path) {
  if (!path) return;
  ensure(
    path.startsWith(user.id + "/") && !path.includes(".."),
    "Invalid path",
  );
  await checked(db.storage.from("resumes").remove([path]));
}
async function replaceDoc(d, f) {
  if (
    !f ||
    !confirm("Replace this source file? Previous report snapshots will remain.")
  )
    return;
  const form = new FormData();
  form.set("file", f);
  const parsed = await api("analyze", form);
  const path = await uploadPrivate(f);
  try {
    await checked(
      db
        .from("resumes")
        .update({
          object_path: path,
          title: f.name,
          body: parsed.text,
          payload: { size: f.size, mime: f.type },
        })
        .eq("id", d.id)
        .eq("deleting", false)
        .select()
        .single(),
    );
  } catch (e) {
    await removeFile(path);
    throw e;
  }
  await removeFile(d.object_path);
  await refresh();
  render();
  note("Replaced privately.");
}
function saveDraft(q, answer) {
  if (!q?.session) return;
  q.draft = answer;
  draftQueue = draftQueue
    .catch(() => {})
    .then(() =>
      checked(
        db
          .from("interview_sessions")
          .update({ payload: { qid: q.id, draft: answer } })
          .eq("id", q.session),
      ),
    );
  return draftQueue;
}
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
  if (error?.status === 429) {
    if (error.code === "over_email_send_rate_limit")
      throw Error(
        "Email provider limit reached. Wait up to one hour before trying again.",
      );
    throw Error("Too many requests. Please wait before retrying.");
  }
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
      "career_conversations",
      "interview_sessions",
      "interview_questions",
    ].map(allRows),
  );
  if (user?.id === id) {
    [
      docs,
      historyRows,
      jobs,
      versions,
      messages,
      sessions,
      threads,
      attempts,
      prompts,
    ] = data;
    pending = docs.filter((d) => d.deleting);
    if (pending.length) {
      const hidden = new Set(pending.map((d) => d.id));
      const hiddenAttempts = new Set(
        attempts.filter((a) => hidden.has(a.resumes_id)).map((a) => a.id),
      );
      docs = docs.filter((d) => !d.deleting);
      historyRows = historyRows.filter((a) => !hidden.has(a.resumes_id));
      versions = versions.filter((a) => !hidden.has(a.resumes_id));
      attempts = attempts.filter((a) => !hidden.has(a.resumes_id));
      sessions = sessions.filter(
        (a) => !hiddenAttempts.has(a.interview_sessions_id),
      );
      prompts = prompts.filter((a) => !hidden.has(a.resumes_id));
    }
    if (thread === undefined) thread = threads[0]?.id || null;
  }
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
  if (["export", "pdf", "document"].includes(path) && r.ok) return r.blob();
  const out = await r
    .json()
    .catch(() => ({ error: "Service temporarily unavailable." }));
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
  if (original && file) path = await uploadPrivate(file);
  try {
    const doc = await add("resumes", {
      body,
      title,
      object_path: path,
      payload: path ? { size: file.size, mime: file.type } : {},
    });
    rid = doc.id;
  } catch (e) {
    if (path) await removeFile(path);
    throw e;
  }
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
              ? selected()
                  .slice(0, 3)
                  .map((m) => m.body.slice(0, 700))
              : [],
        });
  return (await api("ai", { task, data: context + "\n" + q.slice(0, 8500) }))
    .answer;
}
let fromDay = "",
  toDay = "",
  dashQuery = "",
  dashboardReport = {},
  pending = [];
function dayKey(date) {
  const d = new Date(date);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function inRange(stamp, range, start, end, now = new Date()) {
  const day = dayKey(stamp);
  if (range === "Custom")
    return (!start || day >= start) && (!end || day <= end);
  if (range === "All time") return true;
  const first = new Date(now);
  first.setDate(first.getDate() - (parseInt(range) || 1) + 1);
  return day >= dayKey(first) && day <= dayKey(now);
}
function trend(events, monthly) {
  const counts = new Map();
  for (const [date] of events) {
    const d = new Date(date);
    d.setHours(12, 0, 0, 0);
    if (!monthly) d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const key = dayKey(d).slice(0, monthly ? 7 : 10);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const peak = Math.max(1, ...counts.values());
  return (
    [...counts]
      .map(
        ([k, n]) =>
          p((monthly ? "" : "Week of ") + k + " · " + n) +
          bar((n * 100) / peak),
      )
      .join("") || p("No recorded activity.")
  );
}
async function allRows(t) {
  let start = 0,
    data = [];
  while (true) {
    const batch = await checked(
      db
        .from(t)
        .select("*")
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + 499),
    );
    data.push(...batch);
    if (batch.length < 500) return data;
    start += batch.length;
  }
}
function dashboard() {
  const recent = (x) =>
    inRange(x.created_at, period, fromDay, toDay) &&
    (!dashQuery ||
      JSON.stringify([
        x.title,
        x.company,
        x.status,
        x.payload?.role,
        x.payload?.company,
        x.payload?.question,
        x.payload?.skills,
        x.payload?.missing,
        docs.find((d) => d.id === x.resumes_id)?.title,
      ])
        .toLowerCase()
        .includes(dashQuery.toLowerCase()));
  const appRows = jobs.filter(recent),
    rows = historyRows.filter(recent),
    results = sessions.filter(recent),
    resumes = docs.filter(recent),
    uploaded = resumes.filter((x) => x.object_path);
  const upcoming = appRows
    .filter(
      (j) => j.status === statuses[3] && Date.parse(j.interview) > Date.now(),
    )
    .sort((a, b) => Date.parse(a.interview) - Date.parse(b.interview));
  const activities = [
    ...resumes.map((d) => [
      d.created_at,
      "Resume · " + d.title,
      "doc:" + docs.indexOf(d),
    ]),
    ...appRows.map((j) => [
      j.created_at,
      j.company + " · " + j.status,
      "jobview:" + jobs.indexOf(j),
    ]),
    ...rows.map((a) => [
      a.created_at,
      "Analysis · " + a.score + "%",
      "open:" + historyRows.indexOf(a),
    ]),
    ...results.map((a) => [a.created_at, "Interview completed", "practice"]),
  ].sort((a, b) => Date.parse(b[0]) - Date.parse(a[0]));
  return (
    row(
      select(
        "period",
        ["All time", "Today", "7 days", "30 days", "90 days", "Custom"],
        period,
      ),
      period === "Custom"
        ? row(
            field("startDay", "From", fromDay, "date"),
            field("endDay", "Through", toDay, "date"),
          )
        : "",
      field("dashQuery", "Search records", dashQuery, "search"),
      button("apply", "Apply filters"),
      button("exportReport", "Export JSON"),
      button("refresh", "Refresh"),
    ) +
    (pending.length
      ? card(
          "Cleanup required",
          pending
            .map((d, i) => button("retryDelete:" + i, "Retry deletion"))
            .join(""),
        )
      : "") +
    summary(rows, appRows, uploaded, results, resumes, activities) +
    "<section>" +
    card("Weekly activity", trend(activities, false)) +
    card("Monthly activity", trend(activities, true)) +
    card(
      "Job match history",
      rows
        .filter((a) => Number.isFinite(a.payload.match))
        .map(
          (a) =>
            button(
              "matchview:" + historyRows.indexOf(a),
              dayKey(a.created_at) +
                " · " +
                (a.payload.role || "Match") +
                " · " +
                score(a.payload.match),
            ) + bar(a.payload.match),
        )
        .join("") || p("Save a job match to see its score."),
    ) +
    card(
      "Application stages",
      statuses
        .map(
          (s, i) =>
            button(
              "pipeline:" + i,
              s + " · " + appRows.filter((j) => j.status === s).length,
            ) +
            bar(
              (appRows.filter((j) => j.status === s).length * 100) /
                (appRows.length || 1),
            ),
        )
        .join(""),
    ) +
    card(
      "Upcoming interviews",
      upcoming
        .map((j) =>
          p(j.company + " · " + new Date(j.interview).toLocaleString()),
        )
        .join("") || p("No upcoming interviews."),
    ) +
    card(
      "Interview performance",
      results
        .map(
          (a) =>
            p(a.payload.question) +
            p(score(a.payload.score)) +
            bar(a.payload.score || 0),
        )
        .join("") || link("Interview", "Practice now"),
    ) +
    card(
      "Recent activity",
      activities
        .slice(0, 8)
        .map(([date, t, action]) =>
          button(action, new Date(date).toLocaleDateString() + " · " + t),
        )
        .join("") || p("No activity in this period."),
    ) +
    "</section>" +
    card(
      "Document library · all dates",
      docs.map(accountFiles).join("") || link("Upload", "Upload your resume"),
    )
  );
}
function summary(rows, appRows, uploaded, results, resumes, activities) {
  const skills = [...new Set(rows.flatMap((a) => a.payload.skills || []))];
  const gaps = [...new Set(rows.flatMap((a) => a.payload.missing || []))];
  const matches = rows
    .map((x) => x.payload.match)
    .filter((v) => typeof v === "number");
  const stats = {
    Resumes: resumes.length,
    Uploads: uploaded.length,
    "In progress": appRows.filter((x) =>
      statuses.slice(1, 5).includes(x.status),
    ).length,
    "Identified skills": skills.length,
    "Skills to review": gaps.length,
    Applications: appRows.length,
    Offers: appRows.filter((j) => j.status === statuses[5]).length,
    "Mock interviews": results.length,
    Analyses: rows.length,
    "Average quality": rows.length
      ? score(Math.round(rows.reduce((n, x) => n + x.score, 0) / rows.length))
      : "—",
    "Best match": matches.length ? score(Math.max(...matches)) : "—",
    Submitted: appRows.filter((j) => j.status !== "Interested").length,
    "Interviews scheduled": appRows.filter((j) => j.status === statuses[3])
      .length,
  };
  dashboardReport = {
    period,
    fromDay,
    toDay,
    dashQuery,
    stats,
    skills,
    gaps,
    activity: activities.map(([date, event]) => ({ date, event })),
    matches: rows.map((a) => ({
      date: a.created_at,
      role: a.payload.role,
      quality: a.score,
      match: a.payload.match,
    })),
  };
  return (
    "<section>" +
    Object.entries(stats)
      .map(([k, v]) => card(k, '<strong class="score">' + v + "</strong>"))
      .join("") +
    "</section>" +
    card(
      "Recent analyses · quality over time",
      rows
        .map(
          (a, i) =>
            button(
              "open:" + historyRows.indexOf(a),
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
      "Skills across selected reports",
      p(skills.join(", ") || "No saved evidence yet") +
        p("To review · " + (gaps.join(", ") || "—")),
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
      button("pdf", "Download PDF", true),
      button("print", "Print"),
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
    [...jobs]
      .sort((a, b) =>
        sortBy === "Company"
          ? a.company.localeCompare(b.company)
          : sortBy === "Interview date"
            ? (a.interview || "z").localeCompare(b.interview || "z")
            : sortBy === "Application date"
              ? (b.applied || "").localeCompare(a.applied || "")
              : b.created_at.localeCompare(a.created_at),
      )
      .map((j) =>
        (filter && filter !== j.status) ||
        !(j.company + " " + j.title)
          .toLowerCase()
          .includes(search.toLowerCase())
          ? ""
          : card(
              j.company + " · " + j.title,
              p(j.status + " · " + (j.applied || "Undated")) +
                p(j.notes) +
                p(j.payload?.url) +
                p(j.payload?.versionName) +
                p(j.interview ? new Date(j.interview).toLocaleString() : "") +
                "<details><summary>Status history</summary>" +
                (j.payload?.history || []).map((x) => p(x)).join("") +
                "</details>" +
                row(
                  button("edit:" + jobs.indexOf(j), "Edit"),
                  button("remove:" + jobs.indexOf(j), "Delete"),
                  button("compare:" + jobs.indexOf(j), "Compare"),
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
      field("jobUrl", "Job URL", editor.payload?.url, "url") +
        '<label>Resume version<select id="versionUsed"><option value="">None</option>' +
        versions
          .map(
            (x) =>
              '<option value="' +
              esc(x.id) +
              '" ' +
              (editor.payload?.version === x.id ? "selected" : "") +
              ">" +
              esc(x.title) +
              "</option>",
          )
          .join("") +
        "</select></label>" +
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
    select(
      "sort",
      ["Newest", "Company", "Application date", "Interview date"],
      sortBy,
    ) +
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
      (route === "Sign-up" || route === "Login"
        ? button("resend", "Resend verification email")
        : "") +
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
          field("target", "Target role", role) +
            field("targetJob", "Optional job description", job, "area") +
            select(
              "difficulty",
              ["Beginner", "Intermediate", "Advanced", "Expert"],
              difficulty,
            ) +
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
                field(
                  "answer",
                  "Your answer · autosaved",
                  question.draft || "",
                  "area",
                ) +
                (window.SpeechRecognition || window.webkitSpeechRecognition
                  ? button("voice", "Dictate answer")
                  : "") +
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
          attempts
            .map((a, i) => {
              const result = sessions.find(
                  (x) => x.interview_sessions_id === a.id,
                ),
                q = prompts.find((x) => x.id === a.payload.qid);
              return row(
                !result && q
                  ? button("continue:" + i, "Resume · " + q.question)
                  : p(result?.payload.question || "Unfinished"),
                button("dropSession:" + i, "Delete session"),
              );
            })
            .join("") +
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
          "Ask about your current resume, job or next project. Recent replies in this thread are included.",
        ) +
          consent +
          row(
            button("fresh", "New conversation"),
            thread ? button("dropThread", "Delete conversation") : "",
          ) +
          threads
            .map((t, i) =>
              button("thread:" + i, (thread === t.id ? "● " : "") + t.title),
            )
            .join("") +
          selected()
            .slice()
            .reverse()
            .map((m) => p(m.body))
            .join("") +
          field("prompt", "Your question", "", "area") +
          button("send", "Send", true) +
          '<div id="chatRetry"></div>',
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
            p("UTC dates · up to 366 days") +
              row(
                field(
                  "adminStart",
                  "From",
                  new Date(Date.now() - 29 * 86400000)
                    .toISOString()
                    .slice(0, 10),
                  "date",
                ),
                field(
                  "adminEnd",
                  "Through",
                  new Date().toISOString().slice(0, 10),
                  "date",
                ),
              ) +
              button("stats", "Load statistics") +
              button("on", "Enable AI") +
              button("off", "Pause AI") +
              '<div id="stats"></div><details><summary>Manage user AI access</summary><div id="users"></div></details>',
          )
        : p("Administrator access required.");
    default:
      return link("Home", "Return home");
  }
}
let sendingEmail = false,
  savingChat = false;
const retryKey = "resumind.email.until";
function cooldown() {
  const remaining = Math.max(
    0,
    Math.ceil(
      (Number(localStorage.getItem(retryKey) || 0) - Date.now()) / 1000,
    ),
  );
  const label = $("retry");
  if (label) {
    label.textContent = sendingEmail
      ? "Sending…"
      : remaining
        ? "Next email attempt in " +
          remaining +
          "s. Provider limits may last longer."
        : "";
    for (const b of document.querySelectorAll(
      '#auth [data-act="resend"],#auth[data-mail] .primary',
    ))
      b.disabled = !!remaining || sendingEmail;
  }
  return remaining;
}
async function sendOnce(request) {
  ensure(
    !sendingEmail && !cooldown(),
    "Wait for the email timer before retrying.",
  );
  sendingEmail = true;
  cooldown();
  try {
    await checked(request());
    localStorage.setItem(retryKey, Date.now() + 60000);
  } catch (e) {
    if (/limit|wait/i.test(e.message))
      localStorage.setItem(retryKey, Date.now() + 60000);
    throw e;
  } finally {
    sendingEmail = false;
    cooldown();
  }
}
setInterval(() => {
  if ($("retry")) cooldown();
}, 1000);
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
  if ($("auth") && route !== "Reset") {
    if (route !== "Login") $("auth").dataset.mail = "true";
    $("auth").insertAdjacentHTML(
      "beforeend",
      '<p id="retry" role="status"></p>',
    );
    cooldown();
  }
}
async function act(code) {
  const [op, index] = code.split(":"),
    i = Number(index),
    v = (id) => $(id).value.trim();
  switch (op) {
    case "practice":
      go("Interview");
      break;
    case "jobview":
      go("Tracker");
      await act("edit:" + i);
      break;
    case "apply": {
      if (period === "Custom") {
        ensure(
          v("startDay") && v("endDay") && v("startDay") <= v("endDay"),
          "Select a valid start and end date.",
        );
        fromDay = v("startDay");
        toDay = v("endDay");
      }
      dashQuery = v("dashQuery");
      render();
      break;
    }
    case "exportReport": {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(dashboardReport, null, 2)], {
          type: "application/json",
        }),
      );
      a.download = "Resumind-" + dayKey(new Date()) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      break;
    }
    case "refresh":
      await refresh();
      render();
      break;
    case "pipeline":
      filter = statuses[i];
      search = "";
      go("Tracker");
      break;
    case "resend":
      ensure(v("email"), "Enter an email first.");
      await sendOnce(() =>
        db.auth.resend({
          type: "signup",
          email: v("email"),
          options: { emailRedirectTo: location.origin },
        }),
      );
      note("Check your email.");
      break;
    case "download": {
      const d = docs[i];
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await api("document", { id: d.id }));
      a.download = d.title.replace(/[\\/]/g, "_");
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      break;
    }
    case "retryDelete":
    case "erase": {
      const d = op === "erase" ? docs[i] : pending[i];
      if (
        !confirm(
          "Delete this document, its versions, reports and interviews permanently?",
        )
      )
        return;
      const marked = await checked(
        db
          .from("resumes")
          .update({ deleting: true })
          .eq("id", d.id)
          .select()
          .single(),
      );
      try {
        await removeFile(marked.object_path);
        await checked(
          db
            .from("resumes")
            .delete()
            .eq("id", d.id)
            .eq("deleting", true)
            .select()
            .single(),
        );
      } catch {
        await refresh();
        render();
        throw Error("Removal pending. Retry deletion on the dashboard.");
      }
      if (rid === d.id) {
        rid = null;
        question = null;
        file = null;
      }
      await refresh();
      render();
      break;
    }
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
    case "matchview":
    case "open": {
      let a = op !== "doc" ? historyRows[i] : null,
        d = a ? docs.find((x) => x.id === a.resumes_id) : docs[i];
      file = null;
      text = d.body;
      job = a?.payload.job || "";
      company = a?.payload.company || "";
      role = a?.payload.role || "";
      await analyze(op === "matchview" ? "Match" : "Analysis");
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
    case "pdf":
    case "word": {
      let b = await api(
          op === "pdf" ? "pdf" : "export",
          op === "pdf"
            ? {
                theme,
                sections: Object.fromEntries(
                  order.map((k) => [k, parts[k] || ""]),
                ),
              }
            : Object.fromEntries(order.map((k) => [k, parts[k] || ""])),
        ),
        a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download =
        op === "pdf"
          ? (v("version").replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "_") || "Resume") +
            ".pdf"
          : "Resume.docx";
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
      ensure(
        !v("jobUrl") || /^https?:[/][/]/i.test(v("jobUrl")),
        "Enter an HTTP or HTTPS URL.",
      );
      ensure(v("co") && v("titleField"), "Enter company and role.");
      await checked(
        db.from("job_applications").upsert({
          id: editor.id,
          payload: {
            url: v("jobUrl"),
            version: v("versionUsed"),
            versionName: versions.find((x) => x.id === v("versionUsed"))?.title,
            history: [
              ...(editor.payload?.history || []),
              ...(editor.status !== v("status")
                ? [new Date().toISOString() + " · " + v("status")]
                : []),
            ],
          },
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
      role = v("target");
      job = v("targetJob");
      difficulty = v("difficulty");
      ensure(role, "Enter a target role.");
      const q = await ai("question", category + " · " + difficulty);
      if (!rid) await saveResume(text, "Interview resume");
      question = await add("interview_questions", {
        resumes_id: rid,
        question: q,
        payload: { category, role, job, difficulty },
      });
      question.session = (
        await add("interview_sessions", {
          resumes_id: rid,
          payload: { qid: question.id },
        })
      ).id;
      await refresh();
      render();
      break;
    }
    case "voice": {
      const mic = new (
        window.SpeechRecognition || window.webkitSpeechRecognition
      )();
      mic.onresult = (e) => {
        if ($("answer")) {
          $("answer").value += " " + e.results[0][0].transcript;
          $("answer").dispatchEvent(new Event("input", { bubbles: true }));
        }
      };
      mic.onerror = () => note("Dictation unavailable. Type your answer.");
      mic.start();
      break;
    }
    case "continue": {
      const a = attempts[i],
        q = prompts.find((x) => x.id === a.payload.qid);
      const d = docs.find((x) => x.id === q.resumes_id);
      file = null;
      text = d.body;
      job = q.payload.job;
      role = q.payload.role;
      category = q.payload.category;
      difficulty = q.payload.difficulty;
      await analyze("Interview");
      rid = d.id;
      question = { ...q, session: a.id, draft: a.payload.draft };
      render();
      break;
    }
    case "dropSession": {
      const a = attempts[i];
      if (!confirm("Delete the session and its answers?")) return;
      const q =
        a.payload.qid ||
        sessions.find((x) => x.interview_sessions_id === a.id)
          ?.interview_questions_id;
      await checked(db.from("interview_sessions").delete().eq("id", a.id));
      if (q) await checked(db.from("interview_questions").delete().eq("id", q));
      if (question?.session === a.id) question = null;
      await refresh();
      render();
      break;
    }
    case "feedback": {
      const answer = v("answer");
      ensure(answer, "Enter your answer.");
      clearTimeout(draftTimer);
      await saveDraft(question, answer);
      const feedback = await ai(
        "feedback",
        question.question + "\nAnswer: " + answer,
      );
      const s = { id: question.session };
      await add("interview_answers", {
        interview_sessions_id: s.id,
        interview_questions_id: question.id,
        answer,
        payload: {
          question: question.question,
          feedback,
          score: Number(feedback.match(/Score:\s*(\d+)\s*\/100/i)?.[1]),
        },
      });
      question = null;
      await refresh();
      render();
      break;
    }
    case "fresh":
      thread = null;
      render();
      break;
    case "thread":
      thread = threads[i].id;
      render();
      break;
    case "dropThread":
      if (confirm("Delete this conversation?")) {
        await checked(
          db.from("career_conversations").delete().eq("id", thread),
        );
        thread = null;
        await refresh();
        render();
      }
      break;
    case "send": {
      let q = v("prompt");
      ensure(q, "Enter a question.");
      const active = thread;
      let answer;
      try {
        answer = await ai("chat", q);
      } catch (err) {
        if ($("chatRetry")) $("chatRetry").innerHTML = button("send", "Retry");
        throw err;
      }
      ensure(thread === active, "Conversation changed. Please resend.");
      if (!thread)
        thread = (await add("career_conversations", { title: q.slice(0, 55) }))
          .id;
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
    case "manage":
    case "stats":
    case "on":
    case "off": {
      const payload =
        op === "manage"
          ? { account: accounts[i].id, paused: !accounts[i].paused }
          : op === "stats"
            ? {}
            : { enabled: op === "on" };
      if (op !== "stats" && !confirm("Change AI access?")) return;
      const data = await api("admin", {
        ...payload,
        start: v("adminStart"),
        end: v("adminEnd"),
      });
      if (route !== "Admin") return;
      accounts = data.accounts || [];
      delete data.accounts;
      $("users").innerHTML = accounts
        .map((u, i) =>
          button(
            "manage:" + i,
            (u.paused ? "Restore AI · " : "Pause AI · ") + u.id,
          ),
        )
        .join("");
      const { audit, daily, ...stats } = data;
      const health = await (await fetch("/api/v1/health")).json();
      if (route !== "Admin") return;
      $("stats").innerHTML =
        "<section>" +
        Object.entries({ ...stats, ...health })
          .map(([k, n]) =>
            card(
              k,
              '<strong class="score">' +
                esc(typeof n === "boolean" ? (n ? "Yes" : "No") : n) +
                "</strong>",
            ),
          )
          .join("") +
        "</section>" +
        card(
          "Daily AI requests",
          daily
            ?.map(
              (r) =>
                p(r.day + " · " + r.requests) +
                bar(
                  (r.requests * 100) /
                    Math.max(1, ...daily.map((x) => x.requests)),
                ),
            )
            .join("") || p("No requests in range."),
        ) +
        card(
          "Recent audit log",
          audit
            ?.map((a) =>
              p(new Date(a.created_at).toLocaleString() + " · " + a.event),
            )
            .join("") || p("No events yet."),
        );
      break;
    }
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
      await checked(db.auth.signOut({ scope: "local" }));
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
  if (e.target.dataset.replace != null)
    replaceDoc(docs[+e.target.dataset.replace], e.target.files[0]).catch(
      (err) => note(err.message),
    );
  if (id === "sort") {
    sortBy = value;
    $("listed").innerHTML = listed();
  }
  if (id === "period") {
    period = value;
    dashQuery = $("dashQuery").value;
    render();
  }
  if (id === "answer") {
    clearTimeout(draftTimer);
    let q = question;
    q.draft = value;
    draftTimer = setTimeout(
      () => saveDraft(q, value)?.catch(() => note("Draft not saved.")),
      450,
    );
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
  const action = b.dataset.act.split(":")[0];
  if (
    savingChat &&
    ["send", "dropThread", "thread", "fresh", "logout"].includes(action)
  ) {
    note("Please wait for the assistant response to save.");
    return;
  }
  if (action === "send") savingChat = true;
  const old = b.textContent;
  b.disabled = true;
  b.textContent = "Working…";
  try {
    await act(b.dataset.act);
  } catch (err) {
    note(err.message);
  } finally {
    if (action === "send") savingChat = false;
    b.disabled = false;
    b.textContent = old;
    if ($("retry")) cooldown();
  }
};
document.onsubmit = async (e) => {
  e.preventDefault();
  try {
    ensure(db, "Account service unavailable. Check your connection.");
    let email = $("email")?.value.trim(),
      password = $("password")?.value;
    ensure(
      route === "Forgot" || password?.length >= 8,
      "Use at least eight characters.",
    );
    if (route === "Forgot") {
      await sendOnce(() =>
        db.auth.resetPasswordForEmail(email, { redirectTo: location.origin }),
      );
      note("Check your email for a recovery link.");
      return;
    }
    if (route === "Reset") await checked(db.auth.updateUser({ password }));
    if (route === "Sign-up") {
      await sendOnce(() =>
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
      user = (await checked(db.auth.signInWithPassword({ email, password })))
        .user;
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
  if (event === "SIGNED_OUT") {
    location.replace("/");
    return;
  }
  if (event === "PASSWORD_RECOVERY") go("Reset");
  if (event === "SIGNED_IN" && route === "Home") go("Dashboard");
  if (event === "INITIAL_SESSION")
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
