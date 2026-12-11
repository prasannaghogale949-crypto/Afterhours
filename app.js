// Afterhours main script. Sections: helpers, auth, navigation, posts, reactions, board, updates, profile, moderation.
// Security note: everything in this file is visible to every visitor. It is NOT a security layer.
// Real protection lives in Supabase (Row Level Security + RPC permissions).
import { CONFIG } from "./config.js";

const db = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
const $ = (id) => document.getElementById(id);
let user = null, profile = null, qs = [];

let captchaTokens = { login: null, signup: null };
let captchaWidgets = { login: null, signup: null };

const turnstileReady = new Promise((resolve, reject) => {
  if (window.turnstile) return resolve();
  const script = document.getElementById("turnstileApi");
  if (!script) return reject(new Error("Turnstile script is missing."));
  script.addEventListener("load", () => resolve(), { once: true });
  script.addEventListener("error", () => reject(new Error("Turnstile could not load.")), { once: true });
});

async function mountCaptcha(pane) {
  const key = CONFIG.TURNSTILE_SITE_KEY;
  if (!key || key === "PASTE_YOUR_TURNSTILE_SITE_KEY_HERE") {
    say("Turnstile Site Key is not configured yet.");
    return;
  }
  await turnstileReady;
  const containerId = pane === "login" ? "loginCaptcha" : "signupCaptcha";
  const container = $(containerId);
  if (!container) return;

  if (captchaWidgets[pane] !== null) {
    window.turnstile.reset(captchaWidgets[pane]);
    captchaTokens[pane] = null;
    return;
  }

  captchaWidgets[pane] = window.turnstile.render(container, {
    sitekey: key,
    callback: (token) => { captchaTokens[pane] = token; },
    "expired-callback": () => { captchaTokens[pane] = null; },
    "error-callback": () => { captchaTokens[pane] = null; },
    theme: "light",
    size: "normal"
  });
}

function resetCaptcha(pane) {
  captchaTokens[pane] = null;
  if (captchaWidgets[pane] !== null && window.turnstile) {
    window.turnstile.reset(captchaWidgets[pane]);
  }
}


// ───────── helpers ─────────
const emailFor = (u) => `${u.trim().toLowerCase()}@${CONFIG.EMAIL_DOMAIN}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function say(text) {
  const t = $("toast");
  t.textContent = text;
  t.classList.remove("hidden");
  setTimeout(() => t.classList.add("hidden"), 3000);
}
// Never show raw database errors to users (they can reveal table and policy names).
// Messages raised on purpose by our SQL (code P0001) and auth errors are safe to show.
function safeMessage(e, fallback = "Something went wrong. Please try again.") {
  if (e?.code === "P0001" || e?.__isAuthError) return e.message || fallback;
  return fallback;
}
function fail(e, fallback) { console.error(e); say(safeMessage(e, fallback)); }

// ───────── auth ─────────
function authView(signup = false) {
  $("auth").classList.remove("hidden");
  $("app").classList.add("hidden");
  $("loginPane").classList.toggle("hidden", signup);
  $("signupPane").classList.toggle("hidden", !signup);
  const pane = signup ? "signup" : "login";
  mountCaptcha(pane).catch((err) => { console.error(err); say("Security check could not load. Refresh and try again."); });
  if (signup) loadQuestions();
}
$("toSignup").onclick = () => authView(true);
$("toLogin").onclick = () => authView(false);

async function loadQuestions() {
  const box = $("questions");
  box.textContent = "Loading verification questions…";
  try {
    const { data, error } = await db.rpc("get_signup_questions");
    if (error) throw error;
    qs = data || [];
    if (qs.length !== CONFIG.QUESTION_COUNT) throw new Error("Unexpected number of questions");
    box.innerHTML = qs.map((q, i) => `
      <div class="question"><label>${i + 1}. ${esc(q.question)}</label>${
        q.options?.length
          ? `<select class="answer" data-id="${esc(q.id)}" required><option value="">Choose an answer</option>${q.options.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("")}</select>`
          : `<input class="answer" data-id="${esc(q.id)}" required autocomplete="off">`
      }</div>`).join("");
  } catch (err) {
    console.error(err);
    qs = [];
    box.innerHTML = `<div class="notice">Verification questions could not load. Please try again later.</div>`;
  }
}

async function loadProfile() {
  const { data, error } = await db.from("profiles").select("id,username,badge").eq("id", user.id).single();
  if (error) throw error;
  profile = data;
  const m = await db.from("moderators").select("user_id").eq("user_id", user.id).maybeSingle();
  profile.mod = !!m.data;   // UI only. The server must enforce moderator rights itself.
  $("modNav").classList.toggle("hidden", !profile.mod);
  $("moderatorUpdateForm").classList.toggle("hidden", !profile.mod);
}

function enter() {
  $("auth").classList.add("hidden");
  $("app").classList.remove("hidden");
  go("home");
}

$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  const captchaToken = captchaTokens.login;
  if (!captchaToken) return say("Please complete the security check first.");
  const submit = $("loginForm").querySelector('button[type="submit"], button:not([type])');
  if (submit) submit.disabled = true;
  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: emailFor($("lu").value),
      password: $("lp").value,
      options: { captchaToken }
    });
    if (error) { console.error(error); return say("Wrong username or password, or security check failed."); }
    user = data.user;
    await loadProfile();
    enter();
  } catch (x) {
    fail(x);
  } finally {
    resetCaptcha("login");
    if (submit) submit.disabled = false;
  }
};

$("signupForm").addEventListener("invalid", () => say("Please complete the highlighted signup fields correctly."), true);
$("signupForm").onsubmit = async (e) => {
  e.preventDefault();
  const answerEls = [...document.querySelectorAll("#questions .answer")];
  if (qs.length !== CONFIG.QUESTION_COUNT || answerEls.length !== CONFIG.QUESTION_COUNT) {
    return say("Verification questions are not loaded. Refresh and try again.");
  }
  const u = $("su").value.trim(), p = $("sp").value;
  if (p !== $("sc").value) return say("Passwords do not match.");
  if (p.length < 8) return say("Password must contain at least 8 characters.");
  const answers = answerEls.map((x) => ({ id: Number(x.dataset.id), answer: x.value.trim() }));
  if (answers.some((x) => !x.answer)) return say("Please answer all three college questions.");

  const captchaToken = captchaTokens.signup;
  if (!captchaToken) return say("Please complete the security check first.");

  const btn = $("signupButton");
  btn.disabled = true; btn.textContent = "Creating account…";
  try {
    const { data: token, error: verifyError } = await db.rpc("verify_college_answers", { p_answers: answers });
    if (verifyError) throw verifyError;
    if (!token) throw new Error("No verification token");
    const { data, error } = await db.auth.signUp({
      email: emailFor(u), password: p,
      options: { data: { username: u, verification_token: token }, captchaToken },
    });
    if (error) throw error;
    // If this fails in Supabase: Authentication > Providers > Email > turn OFF "Confirm email".
    if (!data.session) throw new Error("Signup did not start a session");
    user = data.user; await loadProfile(); enter(); say("Welcome to Afterhours.");
  } catch (err) {
    fail(err, "Signup failed. Check your answers, or the username may already be taken.");
  } finally {
    resetCaptcha("signup");
    btn.disabled = false; btn.textContent = "Create account";
  }
};

$("logout").onclick = async () => { await db.auth.signOut(); user = null; profile = null; authView(false); };

// ───────── navigation ─────────
document.querySelectorAll("[data-page]").forEach((b) => (b.onclick = () => go(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));

async function go(p) {
  if (p === "moderation" && !profile?.mod) p = "home";   // cosmetic guard; the database enforces the real rule
  ["home", "write", "leaderboard", "updates", "profile", "moderation"].forEach((x) => $(x).classList.toggle("hidden", x !== p));
  document.querySelectorAll("[data-page]").forEach((b) => b.classList.toggle("active", b.dataset.page === p));
  if (p === "home") await feed();
  if (p === "leaderboard") await board("board", 100);
  if (p === "updates") await loadUpdates();
  if (p === "profile") await myProfile();
  if (p === "moderation") await modReports();
}

// All buttons inside generated HTML use data-action (no inline onclick, so the strict CSP works).
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const { action, id, type, rid, act } = el.dataset;
  const run = {
    "react": () => react(id, type),
    "report-blog": () => reportBlog(id),
    "edit-blog": () => editBlog(id),
    "delete-blog": () => deleteBlog(id),
    "edit-update": () => editUpdate(id),
    "delete-update": () => deleteUpdate(id),
    "review": () => review(rid, act),
  }[action];
  if (run) run();
});

// ───────── posts ─────────
async function feed() {
  const r = await db.from("blogs")
    .select("id,author_id,title,category,content,created_at,profiles(username),reactions(user_id,reaction_type)")
    .eq("status", "published").order("created_at", { ascending: false }).limit(60);
  if (r.error) { console.error(r.error); $("feed").textContent = "Could not load posts."; return; }
  $("feed").innerHTML = r.data.length ? r.data.map(postHtml).join("") : "<div class='card'>No posts yet. Be the first to write.</div>";
  await board("miniBoard", 5);
}

function postHtml(p) {
  const good = p.reactions.filter((x) => x.reaction_type === "good").length;
  const bad = p.reactions.filter((x) => x.reaction_type === "bad").length;
  const mine = p.reactions.find((x) => x.user_id === user.id)?.reaction_type;
  const own = p.author_id === user.id;
  const id = esc(p.id);
  const buttons = own
    ? `<button class="btn" data-action="edit-blog" data-id="${id}">Edit</button><button class="btn danger" data-action="delete-blog" data-id="${id}">Delete</button>`
    : `<button class="btn" data-action="react" data-id="${id}" data-type="good">${mine === "good" ? "★ Starred" : "☆ Good star"} · ${good}</button>
       <button class="btn" data-action="react" data-id="${id}" data-type="bad">${mine === "bad" ? "★ Disliked" : "☆ Bad star"} · ${bad}</button>
       <button class="btn" data-action="report-blog" data-id="${id}">Report</button>`;
  return `<article class="card">
    <div class="between"><span class="chip">${esc(p.category)}</span><span class="muted small">${new Date(p.created_at).toLocaleDateString()}</span></div>
    <h2>${esc(p.title)}</h2><div class="muted small">by ${esc(p.profiles?.username || "Anonymous")}</div>
    <p class="postbody">${esc(p.content)}</p><div class="actions">${buttons}</div></article>`;
}

async function editBlog(id) {
  const r = await db.from("blogs").select("title,category,content").eq("id", id).single();
  if (r.error) return fail(r.error);
  $("editId").value = id; $("title").value = r.data.title; $("category").value = r.data.category; $("content").value = r.data.content;
  $("writeHeading").textContent = "Edit your post.";
  go("write");
}
async function deleteBlog(id) {
  if (!confirm("Delete this post permanently?")) return;
  const r = await db.from("blogs").delete().eq("id", id);
  if (r.error) fail(r.error); else say("Post deleted.");
  feed();
}

function resetWriteForm() {
  $("blogForm").reset(); $("editId").value = ""; $("writeHeading").textContent = "Write something.";
}
$("blogForm").onsubmit = async (e) => {
  e.preventDefault();
  const { data: { user: current }, error: authError } = await db.auth.getUser();
  if (authError || !current) return say("Session expired. Please log in again.");
  user = current;
  const id = $("editId").value;
  const fields = { title: $("title").value.trim(), category: $("category").value, content: $("content").value.trim() };
  const r = id
    ? await db.from("blogs").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", id)
    : await db.from("blogs").insert({ ...fields, author_id: current.id });
  if (r.error) return fail(r.error);
  resetWriteForm();
  say(id ? "Post updated." : "Published.");
  go("home");
};
$("cancelEdit").onclick = () => { resetWriteForm(); go("home"); };
$("category").innerHTML = CONFIG.CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join("");

// ───────── reactions & reports ─────────
async function react(id, type) {
  const q = await db.from("reactions").select("id,reaction_type").eq("blog_id", id).eq("user_id", user.id).maybeSingle();
  let r;
  if (q.data?.reaction_type === type) r = await db.from("reactions").delete().eq("id", q.data.id);
  else if (q.data) r = await db.from("reactions").update({ reaction_type: type }).eq("id", q.data.id);
  else r = await db.from("reactions").insert({ blog_id: id, user_id: user.id, reaction_type: type });
  if (r.error) fail(r.error); else feed();
}

async function reportBlog(id) {
  const menu = Object.entries(CONFIG.REPORT_REASONS).map(([n, label]) => `${n} ${label}`).join("\n");
  const v = prompt(`Report reason:\n${menu}`);
  if (!v) return;
  const reason = CONFIG.REPORT_REASONS[v.trim()] || v.trim().slice(0, 300);
  const r = await db.from("reports").insert({ blog_id: id, reporter_id: user.id, reason });
  if (r.error) fail(r.error); else say("Report submitted for review.");
}

// ───────── leaderboard ─────────
async function board(target, limit) {
  const since = new Date(Date.now() - CONFIG.LEADERBOARD_DAYS * 86400000).toISOString();
  const r = await db.from("reactions")
    .select("created_at,blogs!inner(author_id,profiles(username))")
    .eq("reaction_type", "good").gte("created_at", since);
  if (r.error) { console.error(r.error); $(target).textContent = "Could not load the leaderboard."; return; }

  const byAuthor = {};
  (r.data || []).forEach((x) => {
    const authorId = x.blogs?.author_id;
    if (!authorId) return;
    byAuthor[authorId] ??= { name: x.blogs.profiles?.username || "Anonymous", n: 0 };
    byAuthor[authorId].n++;
  });
  const rows = Object.values(byAuthor).sort((a, b) => b.n - a.n).slice(0, limit);
  $(target).innerHTML = rows.length
    ? rows.map((x, i) => `<div class="between row"><span>${i + 1}. ${esc(x.name)}</span><b>${x.n} ★</b></div>`).join("")
    : "No stars received this week.";
}

// ───────── updates (moderators post, everyone reads) ─────────
async function loadUpdates() {
  const r = await db.from("community_updates")
    .select("id,kind,title,body,scheduled_for,created_at,profiles(username)")
    .order("scheduled_for", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false });
  if (r.error) { console.error(r.error); $("updatesList").textContent = "Could not load updates."; return; }
  const rows = r.data || [];
  $("updatesList").innerHTML = rows.length ? rows.map((x) => {
    const future = x.scheduled_for && new Date(x.scheduled_for) > new Date();
    const id = esc(x.id);
    return `<article class="card">
      <div class="between"><span class="chip">${x.kind === "question" ? "Question" : "Announcement"}</span>
        <span class="muted small">${future ? "Upcoming · " + new Date(x.scheduled_for).toLocaleString() : "Posted · " + new Date(x.created_at).toLocaleDateString()}</span></div>
      <h2>${esc(x.title)}</h2><p class="postbody">${esc(x.body)}</p>
      <div class="muted small">Posted by @${esc(x.profiles?.username || "Moderator")}</div>
      ${profile.mod ? `<div class="actions"><button class="btn" data-action="edit-update" data-id="${id}">Edit</button><button class="btn danger" data-action="delete-update" data-id="${id}">Delete</button></div>` : ""}
    </article>`;
  }).join("") : "<p class='muted'>No updates yet. Check back soon.</p>";
}
async function editUpdate(id) {
  const q = await db.from("community_updates").select("kind,title,body,scheduled_for").eq("id", id).single();
  if (q.error) return fail(q.error);
  $("updateKind").value = q.data.kind; $("updateTitle").value = q.data.title; $("updateDetails").value = q.data.body;
  $("updateWhen").value = q.data.scheduled_for ? new Date(q.data.scheduled_for).toISOString().slice(0, 16) : "";
  $("updateForm").dataset.editId = id;
  $("updateForm").scrollIntoView({ behavior: "smooth", block: "center" });
}
async function deleteUpdate(id) {
  if (!confirm("Delete this update?")) return;
  const r = await db.from("community_updates").delete().eq("id", id);
  if (r.error) return fail(r.error);
  say("Update deleted."); loadUpdates();
}
$("updateForm").onsubmit = async (e) => {
  e.preventDefault();
  const form = $("updateForm");                       // not e.currentTarget: it is null after an await
  const editId = form.dataset.editId || "", when = $("updateWhen").value;
  const payload = {
    kind: $("updateKind").value, title: $("updateTitle").value.trim(), body: $("updateDetails").value.trim(),
    scheduled_for: when ? new Date(when).toISOString() : null,
  };
  const r = editId
    ? await db.from("community_updates").update(payload).eq("id", editId)
    : await db.from("community_updates").insert({ ...payload, created_by: user.id });
  if (r.error) return fail(r.error);
  form.reset(); delete form.dataset.editId;
  say(editId ? "Update saved." : "Update posted.");
  loadUpdates();
};

// ───────── profile ─────────
async function myProfile() {
  const r = await db.from("blogs").select("id,title,category,status,reactions(reaction_type)").eq("author_id", user.id).order("created_at", { ascending: false });
  if (r.error) return fail(r.error);
  let good = 0, bad = 0;
  (r.data || []).forEach((p) => p.reactions.forEach((x) => (x.reaction_type === "good" ? good++ : bad++)));
  const badge = good >= 25 ? "Community Favourite" : good >= 10 ? "Rising Voice" : r.data.length >= 5 ? "Regular Writer" : "New Voice";
  $("profileInfo").innerHTML = `<h2>@${esc(profile.username)}</h2><span class="chip">${esc(badge)}</span>
    <div class="between"><div class="card"><div class="score">${r.data.length}</div>Posts</div>
    <div class="card"><div class="score">${good}</div>Good stars</div><div class="card"><div class="score">${bad}</div>Bad stars</div></div>`;
  $("ownPosts").innerHTML = r.data.map((p) => `<p>${esc(p.title)} <span class="muted small">· ${esc(p.status)}</span></p>`).join("") || "No posts yet.";
}

// ───────── moderation ─────────
async function modReports() {
  const r = await db.from("reports").select("id,reason,blogs(id,title,content,profiles(username))").eq("status", "pending").order("created_at");
  if (r.error) { console.error(r.error); $("reports").textContent = "Could not load reports."; return; }
  $("reports").innerHTML = r.data.length ? r.data.map((x) => {
    const rid = esc(x.id);
    return `<div class="card"><span class="chip">${esc(x.reason)}</span>
      <h2>${esc(x.blogs?.title || "Post unavailable")}</h2><p>${esc(x.blogs?.content || "")}</p>
      <p class="muted small">by ${esc(x.blogs?.profiles?.username || "Anonymous")}</p>
      <button class="btn primary" data-action="review" data-rid="${rid}" data-act="publish">Approve</button>
      <button class="btn danger" data-action="review" data-rid="${rid}" data-act="remove">Remove post</button>
      <button class="btn" data-action="review" data-rid="${rid}" data-act="dismiss">Dismiss</button></div>`;
  }).join("") : "No pending reports.";
}
async function review(reportId, action) {
  const { error } = await db.rpc("moderate_report", { p_report_id: reportId, p_action: action });
  if (error) return fail(error);
  say("Review saved."); modReports();
}

// ───────── start ─────────
async function start() {
  const s = await db.auth.getSession();
  if (s.data.session) {
    user = s.data.session.user;
    try { await loadProfile(); enter(); } catch (e) { fail(e); authView(false); }
  } else authView(false);
}
db.auth.onAuthStateChange((_e, s) => { if (!s && user) { user = null; profile = null; authView(false); } });
start();
