const ALLOWED_DOMAIN = "bosta.co";
const DURATION_MS = 60 * 60 * 1000;
const GRACE_MS = 2 * 60 * 1000;
const HEAD = {
  Results: ["Timestamp", "Email", "Role", "MCQ", "TF", "Open", "Total", "Passed"],
  Locks: ["Email", "Locked", "UpdatedAt"],
  Sessions: ["Email", "CodeHash", "CodeExp", "Tries", "SentAt", "TokenHash", "Start", "Role", "State", "GradingAt"]
};

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(HEAD[name]); }
  return s;
}

function find_(s, col, email) {
  const d = s.getDataRange().getValues();
  for (let i = 1; i < d.length; i++) {
    if (String(d[i][col]).trim().toLowerCase() === email) return i + 1;
  }
  return -1;
}

function hash_(v) {
  return "h" + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(v)));
}

// يمنع حقن المعادلات في الشيت
function safe_(v) {
  const s = String(v || "").slice(0, 100);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function isLocked_(email) {
  const s = sheet_("Locks"), row = find_(s, 0, email);
  return row > 0 && s.getRange(row, 2).getValue() === true;
}

function setLock_(email, value) {
  const s = sheet_("Locks"), row = find_(s, 0, email);
  if (row > 0) s.getRange(row, 2, 1, 2).setValues([[value, new Date()]]);
  else s.appendRow([safe_(email), value, new Date()]);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const b = JSON.parse(e.postData.contents || "{}");
  const secret = PropertiesService.getScriptProperties().getProperty("WEBHOOK_SECRET");
  if (!secret || b.secret !== secret) return json_({ error: "Unauthorized" });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return json_(handle_(b));
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function handle_(b) {
  const email = String(b.email || "").trim().toLowerCase();
  if (b.action === "records") return records_();
  if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+$/.test(email)) return { error: "البريد غير صحيح." };

  const s = sheet_("Sessions");
  let row = find_(s, 0, email);
  const now = Date.now();

  if (b.action === "unlock") {
    setLock_(email, false);
    if (row > 0) s.deleteRow(row);
    return { ok: true };
  }
  if (email.split("@")[1] !== ALLOWED_DOMAIN) return { error: "استخدم إيميل الشركة @" + ALLOWED_DOMAIN };
  if (isLocked_(email)) return { error: "تم تسليم الاختبار لهذا البريد من قبل." };

  const get = () => s.getRange(row, 1, 1, 10).getValues()[0];
  const set = (col, v) => s.getRange(row, col).setValue(v);

  if (b.action === "requestCode") {
    if (row < 0) { s.appendRow([email]); row = find_(s, 0, email); }
    if (now - Number(get()[4] || 0) < 60000) return { error: "انتظر دقيقة قبل طلب كود جديد." };
    const code = String(Math.floor(100000 + Math.random() * 900000));
    MailApp.sendEmail(email, "كود دخول اختبار أكاديمية بوسطة", "كود الدخول: " + code + "\nصالح لمدة 10 دقائق.");
    s.getRange(row, 2, 1, 4).setValues([[hash_(code), now + 600000, 0, now]]);
    return { ok: true };
  }

  if (row < 0) return { error: "اطلب كود الدخول أولاً.", auth: false };
  const v = get();

  if (b.action === "verifyCode") {
    if (now > Number(v[2]) || Number(v[3]) >= 5) return { error: "الكود انتهى، اطلب كوداً جديداً." };
    if (hash_(String(b.code).trim()) !== v[1]) { set(4, Number(v[3]) + 1); return { error: "الكود غير صحيح." }; }
    // دخول جديد يلغي أي جهاز سابق
    const token = Utilities.getUuid();
    const start = Number(v[6]) || now;
    s.getRange(row, 2, 1, 2).setValues([["", 0]]);
    s.getRange(row, 6, 1, 3).setValues([[hash_(token), start, v[7] || safe_(b.role)]]);
    return { token: token, state: v[8] || "", remaining: Math.max(0, start + DURATION_MS - now) };
  }

  if (!b.token || hash_(b.token) !== v[5]) return { error: "انتهت الجلسة أو تم الدخول من جهاز آخر. ادخل بكود جديد.", auth: false };
  const end = Number(v[6]) + DURATION_MS;
  const grading = now - Number(v[9] || 0) < 90000;

  if (b.action === "resume") return { state: v[8] || "", remaining: Math.max(0, end - now) };
  if (b.action === "save") {
    if (grading) return { error: "جاري التصحيح بالفعل." };
    if (now > end + GRACE_MS) return { ok: true, late: true };
    set(9, String(b.state || "").slice(0, 45000));
    return { ok: true };
  }
  if (b.action === "claim") {
    if (grading) return { error: "جاري التصحيح بالفعل، انتظر دقيقة." };
    set(10, now);
    return { state: v[8] || "", role: v[7] };
  }
  if (b.action === "release") { set(10, 0); return { ok: true }; }
  if (b.action === "submit") {
    sheet_("Results").appendRow([new Date(), email, v[7], b.mcqScore || 0, b.tfScore || 0,
      b.openScore || 0, b.total || 0, b.passed ? "Yes" : "No"]);
    setLock_(email, true);
    return { ok: true };
  }
  return { error: "Unknown action" };
}

function records_() {
  const locks = {};
  sheet_("Locks").getDataRange().getValues().slice(1).forEach(r => locks[String(r[0]).toLowerCase()] = r[1] === true);
  return {
    records: sheet_("Results").getDataRange().getValues().slice(1).map(r => ({
      timestamp: r[0], email: r[1], role: r[2], mcqScore: r[3], tfScore: r[4],
      openScore: r[5], total: r[6], passed: r[7], locked: locks[String(r[1]).toLowerCase()] !== false
    }))
  };
}

// شغّلها مرة واحدة من المحرر للموافقة على صلاحية إرسال الإيميل
function authorize() {
  MailApp.getRemainingDailyQuota();
  Object.keys(HEAD).forEach(sheet_);
}
