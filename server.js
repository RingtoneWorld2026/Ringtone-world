const express = require("express");
const session = require("express-session");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "change-me-before-publishing";
const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");
const DB_FILE = path.join(DATA_DIR, "ringtones.json");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, "[]", "utf8");

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || "replace-this-session-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" }
}));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use(express.static(path.join(__dirname, "public")));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-");
    cb(null, Date.now() + "-" + safe);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype === "audio/mpeg" || /\.mp3$/i.test(file.originalname);
    cb(ok ? null : new Error("صرف MP3 فائل اپ لوڈ کریں"), ok);
  }
});

function readItems() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
  catch { return []; }
}
function writeItems(items) {
  fs.writeFileSync(DB_FILE, JSON.stringify(items, null, 2), "utf8");
}
function adminOnly(req, res, next) {
  if (!req.session.isAdmin) return res.status(401).json({ error: "پہلے ایڈمن لاگ اِن کریں" });
  next();
}

app.get("/api/ringtones", (_req, res) => res.json(readItems()));
app.post("/api/admin/login", (req, res) => {
  if (!req.body || req.body.password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "پاس ورڈ درست نہیں" });
  }
  req.session.isAdmin = true;
  res.json({ ok: true });
});
app.post("/api/admin/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});
app.post("/api/admin/ringtones", adminOnly, upload.single("audio"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "MP3 فائل منتخب کریں" });
  const items = readItems();
  const item = {
    id: Date.now().toString(),
    title: (req.body.title || req.file.originalname.replace(/\.mp3$/i, "")).trim(),
    category: (req.body.category || "عام").trim(),
    file: "/uploads/" + req.file.filename
  };
  items.unshift(item);
  writeItems(items);
  res.json(item);
});
app.delete("/api/admin/ringtones/:id", adminOnly, (req, res) => {
  const items = readItems();
  const item = items.find(x => x.id === req.params.id);
  if (!item) return res.status(404).json({ error: "رنگ ٹون نہیں ملی" });
  const filename = path.basename(item.file);
  const filePath = path.join(UPLOAD_DIR, filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  writeItems(items.filter(x => x.id !== req.params.id));
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || "درخواست مکمل نہیں ہو سکی" });
});

app.listen(PORT, () => console.log(`Ringtone World running on port ${PORT}`));
