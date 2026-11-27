import Database from 'better-sqlite3';
import path from 'node:path';
import crypto from 'node:crypto';

const dbPath = path.resolve(process.cwd(), 'database.sqlite');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK(role IN ('student', 'faculty', 'admin')),
    name TEXT NOT NULL,
    usn TEXT UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    department TEXT NOT NULL,
    semester INTEGER CHECK(semester IS NULL OR (semester >= 1 AND semester <= 8)),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_code TEXT NOT NULL UNIQUE,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    category_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    department TEXT NOT NULL,
    semester INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Submitted'
      CHECK(status IN ('Submitted', 'Under Review', 'In Progress', 'Resolved', 'Rejected')),
    rejection_reason TEXT,
    assigned_faculty_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    assigned_department TEXT,
    feedback_rating INTEGER CHECK(feedback_rating IS NULL OR (feedback_rating >= 1 AND feedback_rating <= 5)),
    feedback_comment TEXT,
    feedback_submitted_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS complaint_attachments (
    id TEXT PRIMARY KEY,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    stored_filename TEXT NOT NULL,
    anonymized_label TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS complaint_updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    actor_role TEXT NOT NULL CHECK(actor_role IN ('faculty', 'admin', 'system')),
    actor_label TEXT NOT NULL,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
    complaint_code TEXT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_complaints_student ON complaints(student_id);
  CREATE INDEX IF NOT EXISTS idx_complaints_dept ON complaints(department);
  CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
`);

const complaintCols = db
  .prepare("PRAGMA table_info('complaints')")
  .all() as Array<{ name: string }>;
const complaintColNames = new Set(complaintCols.map((c) => c.name));
if (!complaintColNames.has('feedback_rating')) {
  db.exec('ALTER TABLE complaints ADD COLUMN feedback_rating INTEGER');
}
if (!complaintColNames.has('feedback_comment')) {
  db.exec('ALTER TABLE complaints ADD COLUMN feedback_comment TEXT');
}
if (!complaintColNames.has('feedback_submitted_at')) {
  db.exec('ALTER TABLE complaints ADD COLUMN feedback_submitted_at TEXT');
}

const SEED_CATEGORIES: Array<{ name: string; description: string }> = [
  {
    name: 'Classroom Facilities',
    description: 'Projectors, seating, ventilation, lighting, smart boards, and classroom maintenance.',
  },
  {
    name: 'Laboratory Issues',
    description: 'Lab equipment, computer systems, software licenses, safety gear, and consumables.',
  },
  {
    name: 'Faculty-Related Complaints',
    description: 'Academic delivery, scheduling concerns, assessment fairness, or classroom conduct.',
  },
  {
    name: 'Canteen Issues',
    description: 'Food hygiene, pricing, seating capacity, billing, and service quality.',
  },
  {
    name: 'Transportation Issues',
    description: 'College bus routes, punctuality, vehicle condition, and pass administration.',
  },
  {
    name: 'Hostel Issues',
    description: 'Room maintenance, mess quality, internet connectivity, security, and curfew rules.',
  },
  {
    name: 'Drinking Water and Washroom Issues',
    description: 'RO water availability, sanitation, plumbing repairs, and restroom hygiene.',
  },
  {
    name: 'Harassment or Misbehaviour',
    description: 'Confidential reporting of ragging, bullying, discrimination, or misconduct.',
  },
  {
    name: 'Examination-Related Issues',
    description: 'Exam timetable clashes, hall tickets, evaluation queries, and result discrepancies.',
  },
  {
    name: 'Other College Issues',
    description: 'Library resources, sports complex, administrative delays, or general campus matters.',
  },
];

const existingCatCount = (
  db.prepare('SELECT COUNT(*) AS count FROM categories').get() as { count: number }
).count;

if (existingCatCount === 0) {
  const insertCat = db.prepare(
    'INSERT INTO categories (name, description) VALUES (?, ?)'
  );
  const seedTx = db.transaction(() => {
    for (const cat of SEED_CATEGORIES) {
      insertCat.run(cat.name, cat.description);
    }
  });
  seedTx();
}

// Optional headless admin bootstrap from environment variables
const envAdminEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
const envAdminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD;
if (envAdminEmail && envAdminPassword && envAdminPassword.length >= 8) {
  const adminExists = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get() as {
      count: number;
    }
  ).count;
  if (adminExists === 0) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(envAdminPassword, salt, 64).toString('hex');
    const passwordHash = `${salt}:${derived}`;
    db.prepare(
      `INSERT INTO users (role, name, usn, email, password_hash, department, semester)
       VALUES ('admin', 'System Administrator', NULL, ?, ?, 'Administration & Facilities', NULL)`
    ).run(envAdminEmail, passwordHash);
  }
}

export default db;
