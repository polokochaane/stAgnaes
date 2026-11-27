const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
require("dotenv").config();

const pool = require("./db");
const {
  stageBookForBorrow,
  getStagedFilePath,
  deleteStagedBook,
  deleteAllStagedForResourceUser
} = require("./bookStager");

const app = express();
app.use(cors());
app.use(express.json());

// Ensure books asset directory exists (adjust if your bookStager uses a different folder)
const booksAssetDir = path.join(__dirname, "assets", "books");
if (!fs.existsSync(booksAssetDir)) {
  fs.mkdirSync(booksAssetDir, { recursive: true });
}

const bookStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, booksAssetDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 60);
    cb(null, `${Date.now()}-${safeBase}${ext}`);
  }
});

const uploadBook = multer({
  storage: bookStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (req, file, cb) => {
    const allowedExts = [".pdf", ".epub"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExts.includes(ext)) {
      return cb(new Error("Only .pdf and .epub files are supported."));
    }
    cb(null, true);
  }
});

function handleOptionalBookUpload(req, res, next) {
  const contentType = req.headers["content-type"] || "";
  if (!contentType.includes("multipart/form-data")) {
    return next();
  }
  uploadBook.single("book_file")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || "Book file upload failed." });
    }
    next();
  });
}

function isBookCategory(category) {
  return ["books", "book", "textbook"].includes(String(category || "").trim().toLowerCase());
}

function formatTimestamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", service: "St Agnes SDRIMS Node API", database: "MySQL connected" });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

// ---------------- AUTH ----------------
app.post("/api/auth/login", async (req, res) => {
  try {
    const fullName = String(req.body.fullName || "").trim();
    const userNumber = String(req.body.userNumber || "").trim();
    const role = String(req.body.role || "STUDENT").trim().toUpperCase();
    const staffPin = String(req.body.staffPin || "").trim();

    if (!fullName || !userNumber) {
      return res.status(400).json({ error: "Name and number are both required." });
    }

    const [rows] = await pool.query(
      `SELECT id, full_name, user_number, role, staff_pin
       FROM users
       WHERE LOWER(TRIM(full_name)) = LOWER(?)
         AND LOWER(TRIM(user_number)) = LOWER(?)
         AND role = ?
       LIMIT 1`,
      [fullName, userNumber, role]
    );

    if (!rows.length) {
      return res.status(401).json({ error: "Invalid credentials or role. Create an account first if new." });
    }

    const user = rows[0];
    if (role === "STAFF" && user.staff_pin !== staffPin) {
      return res.status(401).json({ error: "Incorrect staff PIN." });
    }

    return res.json({
      user: {
        id: user.id,
        name: user.full_name,
        userNumber: user.user_number,
        role: user.role
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const fullName = String(req.body.fullName || "").trim();
    const userNumber = String(req.body.userNumber || "").trim();
    const role = String(req.body.role || "STUDENT").trim().toUpperCase() === "STAFF" ? "STAFF" : "STUDENT";
    const staffPin = String(req.body.staffPin || "").trim();

    if (!fullName || !userNumber) {
      return res.status(400).json({ error: "Name and number are both required." });
    }
    if (role === "STAFF" && staffPin.length < 4) {
      return res.status(400).json({ error: "Staff PIN must be at least 4 digits." });
    }

    const [existing] = await pool.query(
      "SELECT id FROM users WHERE LOWER(user_number) = LOWER(?) LIMIT 1",
      [userNumber]
    );
    if (existing.length) {
      return res.status(409).json({ error: "That number is already registered. Please switch to Login." });
    }

    const [result] = await pool.query(
      "INSERT INTO users (full_name, user_number, role, staff_pin) VALUES (?, ?, ?, ?)",
      [fullName, userNumber, role, role === "STAFF" ? staffPin : ""]
    );

    return res.status(201).json({
      user: {
        id: result.insertId,
        name: fullName,
        userNumber,
        role
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ---------------- RESOURCES & BORROW/RETURN ----------------
app.get("/api/resources", async (req, res) => {
  try {
    const userNumber = String(req.query.userNumber || "").trim();
    const [resources] = await pool.query("SELECT * FROM resources ORDER BY id ASC");
    const [logs] = await pool.query("SELECT * FROM borrow_logs ORDER BY log_id DESC");

    let activeByResource = new Map();
    if (userNumber) {
      const userLogs = logs.filter(
        (l) => String(l.user_number).toLowerCase() === userNumber.toLowerCase()
      );
      for (const r of resources) {
        const latest = userLogs.find((l) => Number(l.resource_id) === Number(r.id));
        activeByResource.set(Number(r.id), Boolean(latest && latest.action === "BORROWED"));
      }
    }

    const enriched = resources.map((r) => ({
      ...r,
      hasActiveBorrow: activeByResource.get(Number(r.id)) || false
    }));

    return res.json({ resources: enriched, logs });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/resources", handleOptionalBookUpload, async (req, res) => {
  try {
    const actorRole = String(req.body.actorRole || "").toUpperCase();
    if (actorRole !== "STAFF") {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(403).json({ error: "Only Librarian or Teacher can add resources." });
    }

    const name = String(req.body.name || "").trim();
    const category = String(req.body.category || "").trim();
    const totalStock = Number(req.body.totalStock);
    const availableStock = Number(req.body.availableStock);
    const conditionStatus = String(req.body.conditionStatus || "Good").trim();
    const notes = String(req.body.notes || "").trim();
    const assetFilename = req.file
      ? req.file.filename
      : (req.body.assetFilename ? String(req.body.assetFilename).trim() : null);

    if (!name || !category) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ error: "Name and category are required." });
    }
    if (!Number.isInteger(totalStock) || !Number.isInteger(availableStock) || totalStock < 0 || availableStock < 0) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ error: "Stock numbers must be 0 or greater." });
    }
    if (availableStock > totalStock) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ error: "Available stock cannot exceed total stock." });
    }
    if (isBookCategory(category) && !assetFilename) {
      return res.status(400).json({ error: "Please select a book file (.pdf or .epub) from your computer." });
    }

    const [result] = await pool.query(
      `INSERT INTO resources (name, category, total_stock, available_stock, condition_status, asset_filename, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, category, totalStock, availableStock, conditionStatus, assetFilename, notes]
    );

    return res.status(201).json({
      id: result.insertId,
      assetFilename
    });
  } catch (err) {
    if (req.file && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (_) {}
    }
    return res.status(500).json({ error: err.message });
  }
});

app.put("/api/resources/:id", async (req, res) => {
  try {
    const actorRole = String(req.body.actorRole || "").toUpperCase();
    if (actorRole !== "STAFF") {
      return res.status(403).json({ error: "Only Librarian or Teacher can edit resources." });
    }

    const id = Number(req.params.id);
    const name = String(req.body.name || "").trim();
    const category = String(req.body.category || "").trim();
    const totalStock = Number(req.body.totalStock);
    const availableStock = Number(req.body.availableStock);
    const conditionStatus = String(req.body.conditionStatus || "Good").trim();
    const notes = String(req.body.notes || "").trim();

    if (!name || !category || availableStock > totalStock || totalStock < 0 || availableStock < 0) {
      return res.status(400).json({ error: "Invalid resource fields." });
    }

    await pool.query(
      `UPDATE resources
       SET name = ?, category = ?, total_stock = ?, available_stock = ?, condition_status = ?, notes = ?
       WHERE id = ?`,
      [name, category, totalStock, availableStock, conditionStatus, notes, id]
    );

    return res.json({ updated: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete("/api/resources/:id", async (req, res) => {
  try {
    const actorRole = String(req.query.actorRole || "").toUpperCase();
    if (actorRole !== "STAFF") {
      return res.status(403).json({ error: "Only Librarian or Teacher can delete resources." });
    }

    const id = Number(req.params.id);
    const [logs] = await pool.query("SELECT staged_file_key FROM borrow_logs WHERE resource_id = ?", [id]);
    for (const row of logs) {
      deleteStagedBook(row.staged_file_key);
    }

    await pool.query("DELETE FROM resources WHERE id = ?", [id]);
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/resources/:id/borrow", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const resourceId = Number(req.params.id);
    const userName = String(req.body.userName || "").trim();
    const userNumber = String(req.body.userNumber || "").trim();
    const userRole = String(req.body.userRole || "Student").trim();

    if (!userName || !userNumber) {
      await conn.rollback();
      return res.status(400).json({ error: "User details required to borrow." });
    }

    const [rows] = await conn.query("SELECT * FROM resources WHERE id = ? FOR UPDATE", [resourceId]);
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ error: "Resource not found." });
    }

    const resource = rows[0];
    if (resource.available_stock <= 0) {
      await conn.rollback();
      return res.status(409).json({ error: "No units available to borrow." });
    }

    await conn.query(
      "UPDATE resources SET available_stock = available_stock - 1 WHERE id = ? AND available_stock > 0",
      [resourceId]
    );

    const ts = formatTimestamp();
    const [logRes] = await conn.query(
      `INSERT INTO borrow_logs (resource_id, resource_name, action, user_name, user_number, user_role, staged_file_key, timestamp)
       VALUES (?, ?, 'BORROWED', ?, ?, ?, NULL, ?)`,
      [resource.id, resource.name, userName, userNumber, userRole, ts]
    );

    let stagedKey = null;
    if (isBookCategory(resource.category)) {
      stagedKey = stageBookForBorrow(resource, userNumber, logRes.insertId);
      if (stagedKey) {
        await conn.query("UPDATE borrow_logs SET staged_file_key = ? WHERE log_id = ?", [stagedKey, logRes.insertId]);
      }
    }

    await conn.commit();
    return res.json({
      borrowed: true,
      logId: logRes.insertId,
      stagedFileAvailable: Boolean(stagedKey)
    });
  } catch (err) {
    await conn.rollback();
    return res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

app.post("/api/resources/:id/return", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const resourceId = Number(req.params.id);
    const userName = String(req.body.userName || "").trim();
    const userNumber = String(req.body.userNumber || "").trim();
    const userRole = String(req.body.userRole || "Student").trim();

    const [rows] = await conn.query("SELECT * FROM resources WHERE id = ? FOR UPDATE", [resourceId]);
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ error: "Resource not found." });
    }

    const resource = rows[0];
    if (resource.available_stock >= resource.total_stock) {
      await conn.rollback();
      return res.status(409).json({ error: "All units are already returned." });
    }

    await conn.query(
      "UPDATE resources SET available_stock = available_stock + 1 WHERE id = ? AND available_stock < total_stock",
      [resourceId]
    );

    const [userLogs] = await conn.query(
      "SELECT staged_file_key FROM borrow_logs WHERE resource_id = ? AND LOWER(user_number) = LOWER(?)",
      [resourceId, userNumber]
    );
    const revokedCount = deleteAllStagedForResourceUser(resourceId, userNumber, userLogs);

    const ts = formatTimestamp();
    await conn.query(
      `INSERT INTO borrow_logs (resource_id, resource_name, action, user_name, user_number, user_role, staged_file_key, timestamp)
       VALUES (?, ?, 'RETURNED', ?, ?, ?, NULL, ?)`,
      [resource.id, resource.name, userName, userNumber, userRole, ts]
    );

    await conn.commit();
    return res.json({
      returned: true,
      accessRevoked: true,
      deletedStagedFiles: revokedCount
    });
  } catch (err) {
    await conn.rollback();
    return res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// ---------------- VIEW-ONLY SECURED BOOK STREAM ----------------
app.get("/api/books/:id/stream", async (req, res) => {
  try {
    const resourceId = Number(req.params.id);
    const userNumber = String(req.query.userNumber || "").trim();

    if (!userNumber) {
      return res.status(401).json({ error: "Student/Staff number required to read." });
    }

    const [resRows] = await pool.query("SELECT * FROM resources WHERE id = ? LIMIT 1", [resourceId]);
    if (!resRows.length) {
      return res.status(404).json({ error: "Book not found." });
    }
    const resource = resRows[0];
    if (!isBookCategory(resource.category)) {
      return res.status(400).json({ error: "Only Book / Textbook resources can be opened in the reader." });
    }

    const [logs] = await pool.query(
      `SELECT * FROM borrow_logs
       WHERE resource_id = ? AND LOWER(user_number) = LOWER(?)
       ORDER BY log_id DESC`,
      [resourceId, userNumber]
    );

    const latest = logs[0];
    if (!latest || latest.action !== "BORROWED") {
      for (const row of logs) {
        deleteStagedBook(row.staged_file_key);
      }
      return res.status(403).json({
        error: "Access revoked: you do not have an active borrow record for this book."
      });
    }

    let stagedPath = getStagedFilePath(latest.staged_file_key);
    if (!stagedPath) {
      const reStagedKey = stageBookForBorrow(resource, userNumber, latest.log_id);
      if (reStagedKey) {
        await pool.query("UPDATE borrow_logs SET staged_file_key = ? WHERE log_id = ?", [reStagedKey, latest.log_id]);
        stagedPath = getStagedFilePath(reStagedKey);
      }
    }

    if (!stagedPath) {
      return res.status(404).json({
        error: "PDF file not available in local private storage for this book."
      });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="view-only-book.pdf"');
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return res.sendFile(stagedPath);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ---------------- LEARNING & PRACTICAL QUIZZES ----------------
app.get("/api/learning/subjects", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT DISTINCT subject FROM study_topics ORDER BY subject ASC");
    return res.json({ subjects: rows.map((r) => r.subject) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/learning/topics", async (req, res) => {
  try {
    const subject = String(req.query.subject || "").trim();
    if (!subject) {
      const [allTopics] = await pool.query("SELECT * FROM study_topics ORDER BY id ASC");
      return res.json({ topics: allTopics });
    }
    const [topics] = await pool.query(
      "SELECT * FROM study_topics WHERE subject = ? ORDER BY id ASC",
      [subject]
    );
    return res.json({ topics });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/learning/topics/:topicId/quiz", async (req, res) => {
  try {
    const topicId = Number(req.params.topicId);
    const [questions] = await pool.query(
      "SELECT * FROM practical_quizzes WHERE topic_id = ? ORDER BY id ASC",
      [topicId]
    );
    return res.json({ questions });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/learning/quiz-results", async (req, res) => {
  try {
    const topicId = Number(req.body.topicId);
    const topicTitle = String(req.body.topicTitle || "").trim();
    const studentNumber = String(req.body.studentNumber || "").trim();
    const score = Number(req.body.score);
    const totalQuestions = Number(req.body.totalQuestions);
    const ts = formatTimestamp();

    if (!topicId || !studentNumber || Number.isNaN(score) || Number.isNaN(totalQuestions)) {
      return res.status(400).json({ error: "Invalid quiz result payload." });
    }

    const [result] = await pool.query(
      `INSERT INTO quiz_results (topic_id, topic_title, student_number, score, total_questions, timestamp)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [topicId, topicTitle, studentNumber, score, totalQuestions, ts]
    );

    return res.status(201).json({ id: result.insertId, timestamp: ts });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/learning/quiz-results", async (req, res) => {
  try {
    const studentNumber = String(req.query.studentNumber || "").trim();
    if (!studentNumber) {
      return res.json({ results: [] });
    }
    const [rows] = await pool.query(
      "SELECT * FROM quiz_results WHERE LOWER(student_number) = LOWER(?) ORDER BY id DESC",
      [studentNumber]
    );
    return res.json({ results: rows });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, () => {
  console.log(`St Agnes SDRIMS Node API listening on http://127.0.0.1:${PORT}`);
});