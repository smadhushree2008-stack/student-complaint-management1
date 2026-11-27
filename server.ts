import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import db from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  signAuthToken,
  requireAuth,
  requireRole,
} from './server/auth.ts';
import type { AuthenticatedRequest } from './server/auth.ts';
import {
  COMPLAINT_STATUSES,
  DEPARTMENTS,
  STUDENT_DEPARTMENTS,
} from './src/types.ts';
import type {
  AuthUser,
  ComplaintAttachment,
  ComplaintStatus,
  ComplaintUpdate,
  UserRole,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, UPLOAD_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME_EXT[file.mimetype] || '.bin';
      cb(null, `att_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per file
    files: 3,
  },
  fileFilter: (_req, file, cb) => {
    if (!Object.prototype.hasOwnProperty.call(ALLOWED_MIME_EXT, file.mimetype)) {
      cb(new Error('Unsupported file type. Allowed: JPG, PNG, WebP, PDF, TXT.'));
      return;
    }
    cb(null, true);
  },
});

function removeUploadedFiles(files: Express.Multer.File[] | undefined): void {
  if (!files) return;
  for (const file of files) {
    const resolved = path.resolve(UPLOAD_DIR, path.basename(file.filename));
    if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
}

function isValidEmail(email: unknown): email is string {
  return (
    typeof email === 'string' &&
    email.trim().length >= 5 &&
    email.trim().length <= 150 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

function isValidUsn(usn: unknown): usn is string {
  return (
    typeof usn === 'string' &&
    /^[A-Za-z0-9]{4,20}$/.test(usn.trim())
  );
}

function sanitizeText(val: unknown, min: number, max: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (trimmed.length < min || trimmed.length > max) return null;
  return trimmed;
}

function attachDetailsToComplaints<T extends { id: number }>(rows: T[]) {
  if (rows.length === 0) return [];
  const attStmt = db.prepare(
    `SELECT id, anonymized_label AS label, mime_type, size_bytes
     FROM complaint_attachments
     WHERE complaint_id = ?
     ORDER BY created_at ASC`
  );
  const updStmt = db.prepare(
    `SELECT id, actor_role, actor_label, previous_status, new_status, note, created_at
     FROM complaint_updates
     WHERE complaint_id = ?
     ORDER BY id ASC`
  );

  return rows.map((row) => ({
    ...row,
    attachments: attStmt.all(row.id) as ComplaintAttachment[],
    updates: updStmt.all(row.id) as ComplaintUpdate[],
  }));
}

function generateComplaintCode(): string {
  const year = new Date().getFullYear();
  const row = db
    .prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM complaints')
    .get() as { nextId: number };
  const seq = String(row.nextId).padStart(4, '0');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CMP-${year}-${seq}-${suffix}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------------- Health & Setup Status ----------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/setup-status', (_req, res) => {
  const adminRow = db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'")
    .get() as { count: number };
  const facultyRow = db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'faculty'")
    .get() as { count: number };
  const studentRow = db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'student'")
    .get() as { count: number };
  const envConfigured = Boolean(
    process.env.ADMIN_BOOTSTRAP_EMAIL?.trim() &&
      process.env.ADMIN_BOOTSTRAP_PASSWORD &&
      process.env.ADMIN_BOOTSTRAP_PASSWORD.length >= 8
  );

  res.json({
    adminConfigured: adminRow.count > 0,
    facultyCount: facultyRow.count,
    studentCount: studentRow.count,
    envBootstrapActive: envConfigured,
  });
});

app.post('/api/auth/setup-admin', (req: Request, res: Response) => {
  if (
    process.env.ADMIN_BOOTSTRAP_PASSWORD &&
    process.env.ADMIN_BOOTSTRAP_PASSWORD.length >= 8
  ) {
    res.status(403).json({
      error: 'Administrator account is managed via server environment configuration.',
    });
    return;
  }

  const name = sanitizeText(req.body?.name, 2, 100);
  const emailRaw = req.body?.email;
  const password = req.body?.password;

  if (!name) {
    res.status(400).json({ error: 'Administrator name must be 2–100 characters.' });
    return;
  }
  if (!isValidEmail(emailRaw)) {
    res.status(400).json({ error: 'Please enter a valid official email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be 8–128 characters.' });
    return;
  }

  const email = emailRaw.trim().toLowerCase();

  try {
    const createdUser = db.transaction(() => {
      const existingAdmins = db
        .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'")
        .get() as { count: number };
      if (existingAdmins.count > 0) {
        return { conflict: 'Administrator account has already been initialized.' };
      }

      const duplicateEmail = db
        .prepare('SELECT id FROM users WHERE email = ?')
        .get(email);
      if (duplicateEmail) {
        return { conflict: 'An account with this email already exists.' };
      }

      const passwordHash = hashPassword(password);
      const info = db
        .prepare(
          `INSERT INTO users (role, name, usn, email, password_hash, department, semester)
           VALUES ('admin', ?, NULL, ?, ?, 'Administration & Facilities', NULL)`
        )
        .run(name, email, passwordHash);

      const user = db
        .prepare(
          `SELECT id, role, name, usn, email, department, semester, is_active, created_at
           FROM users WHERE id = ?`
        )
        .get(info.lastInsertRowid) as AuthUser;

      return { user };
    })();

    if ('conflict' in createdUser) {
      res.status(409).json({ error: createdUser.conflict });
      return;
    }

    const token = signAuthToken(createdUser.user.id, createdUser.user.role);
    res.status(201).json({ token, user: createdUser.user });
  } catch {
    res.status(500).json({ error: 'Failed to initialize administrator account.' });
  }
});

// ---------------- Categories (Public active list) ----------------

app.get('/api/categories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, description, is_active
       FROM categories
       WHERE is_active = 1
       ORDER BY id ASC`
    )
    .all();
  res.json({ categories: rows });
});

// ---------------- Auth Endpoints ----------------

app.post('/api/auth/register-student', (req: Request, res: Response) => {
  const name = sanitizeText(req.body?.name, 2, 100);
  const usnRaw = req.body?.usn;
  const emailRaw = req.body?.email;
  const password = req.body?.password;
  const department = req.body?.department;
  const semesterNum = Number(req.body?.semester);

  if (!name) {
    res.status(400).json({ error: 'Student name must be 2–100 characters.' });
    return;
  }
  if (!isValidUsn(usnRaw)) {
    res.status(400).json({ error: 'USN must be 4–20 alphanumeric characters (e.g., 1MS23CS045).' });
    return;
  }
  if (!isValidEmail(emailRaw)) {
    res.status(400).json({ error: 'Please provide a valid college email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  if (typeof department !== 'string' || !STUDENT_DEPARTMENTS.includes(department)) {
    res.status(400).json({ error: 'Please select a valid academic department.' });
    return;
  }
  if (!Number.isInteger(semesterNum) || semesterNum < 1 || semesterNum > 8) {
    res.status(400).json({ error: 'Semester must be an integer between 1 and 8.' });
    return;
  }

  const email = emailRaw.trim().toLowerCase();
  const usn = usnRaw.trim().toUpperCase();

  const existingEmail = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(email);
  if (existingEmail) {
    res.status(409).json({ error: 'An account with this college email is already registered.' });
    return;
  }

  const existingUsn = db
    .prepare('SELECT id FROM users WHERE usn = ?')
    .get(usn);
  if (existingUsn) {
    res.status(409).json({ error: 'This USN is already registered in the system.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO users (role, name, usn, email, password_hash, department, semester)
       VALUES ('student', ?, ?, ?, ?, ?, ?)`
    )
    .run(name, usn, email, passwordHash, department, semesterNum);

  const user = db
    .prepare(
      `SELECT id, role, name, usn, email, department, semester, is_active, created_at
       FROM users WHERE id = ?`
    )
    .get(info.lastInsertRowid) as AuthUser;

  const token = signAuthToken(user.id, user.role);
  res.status(201).json({ token, user });
});

app.post('/api/auth/register-faculty', (req: Request, res: Response) => {
  const name = sanitizeText(req.body?.name, 2, 100);
  const emailRaw = req.body?.email;
  const password = req.body?.password;
  const department = req.body?.department;

  if (!name) {
    res.status(400).json({ error: 'Faculty name must be 2–100 characters.' });
    return;
  }
  if (!isValidEmail(emailRaw)) {
    res.status(400).json({ error: 'Please provide a valid Gmail or college email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  if (typeof department !== 'string' || !DEPARTMENTS.includes(department)) {
    res.status(400).json({ error: 'Please select a valid academic department.' });
    return;
  }

  const email = emailRaw.trim().toLowerCase();

  const existingEmail = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(email);
  if (existingEmail) {
    res.status(409).json({ error: 'An account with this email is already registered.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO users (role, name, usn, email, password_hash, department, semester)
       VALUES ('faculty', ?, NULL, ?, ?, ?, NULL)`
    )
    .run(name, email, passwordHash, department);

  const user = db
    .prepare(
      `SELECT id, role, name, usn, email, department, semester, is_active, created_at
       FROM users WHERE id = ?`
    )
    .get(info.lastInsertRowid) as AuthUser;

  const token = signAuthToken(user.id, user.role);
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const emailRaw = req.body?.email;
  const password = req.body?.password;

  if (!isValidEmail(emailRaw) || typeof password !== 'string' || password.length === 0) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const email = emailRaw.trim().toLowerCase();

  const row = db
    .prepare(
      `SELECT id, role, name, usn, email, password_hash, department, semester, is_active, created_at
       FROM users
       WHERE email = ?`
    )
    .get(email) as (AuthUser & { password_hash: string }) | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (row.is_active !== 1) {
    res.status(403).json({ error: 'Your account has been deactivated. Contact the administrator.' });
    return;
  }

  const user: AuthUser = {
    id: row.id,
    role: row.role,
    name: row.name,
    usn: row.usn,
    email: row.email,
    department: row.department,
    semester: row.semester,
    is_active: row.is_active,
    created_at: row.created_at,
  };

  const token = signAuthToken(user.id, user.role);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

// ---------------- Student Endpoints ----------------

app.get(
  '/api/student/complaints',
  requireAuth,
  requireRole('student'),
  (req: AuthenticatedRequest, res: Response) => {
    const studentId = req.user!.id;
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    let sql = `
      SELECT id, complaint_code, category_id, category_name, subject, description,
             department, semester, status, rejection_reason, assigned_department,
             feedback_rating, feedback_comment, feedback_submitted_at,
             created_at, updated_at
      FROM complaints
      WHERE student_id = ?
    `;
    const params: Array<string | number> = [studentId];

    if (statusFilter && COMPLAINT_STATUSES.includes(statusFilter as ComplaintStatus)) {
      sql += ' AND status = ?';
      params.push(statusFilter);
    }

    if (search) {
      sql += ' AND (complaint_code LIKE ? OR subject LIKE ? OR category_name LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    sql += ' ORDER BY id DESC';

    const rows = db.prepare(sql).all(...params) as Array<{ id: number }>;
    res.json({ complaints: attachDetailsToComplaints(rows) });
  }
);

app.get(
  '/api/student/complaints/:code',
  requireAuth,
  requireRole('student'),
  (req: AuthenticatedRequest, res: Response) => {
    const code = String(req.params.code || '').trim();
    const row = db
      .prepare(
        `SELECT id, complaint_code, category_id, category_name, subject, description,
                department, semester, status, rejection_reason, assigned_department,
                feedback_rating, feedback_comment, feedback_submitted_at,
                created_at, updated_at
         FROM complaints
         WHERE complaint_code = ? AND student_id = ?`
      )
      .get(code, req.user!.id) as { id: number } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const [complaint] = attachDetailsToComplaints([row]);
    res.json({ complaint });
  }
);

app.post(
  '/api/student/complaints',
  requireAuth,
  requireRole('student'),
  (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    upload.array('attachments', 3)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'File upload failed.' });
        return;
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) || [];
    const student = req.user!;

    const categoryId = Number(req.body?.categoryId);
    const subject = sanitizeText(req.body?.subject, 5, 160);
    const description = sanitizeText(req.body?.description, 15, 4000);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      removeUploadedFiles(files);
      res.status(400).json({ error: 'Please select a valid complaint category.' });
      return;
    }
    if (!subject) {
      removeUploadedFiles(files);
      res.status(400).json({ error: 'Complaint subject must be 5–160 characters.' });
      return;
    }
    if (!description) {
      removeUploadedFiles(files);
      res.status(400).json({ error: 'Detailed description must be 15–4000 characters.' });
      return;
    }

    const category = db
      .prepare('SELECT id, name FROM categories WHERE id = ? AND is_active = 1')
      .get(categoryId) as { id: number; name: string } | undefined;

    if (!category) {
      removeUploadedFiles(files);
      res.status(400).json({ error: 'Selected complaint category is not available.' });
      return;
    }

    if (!student.semester) {
      removeUploadedFiles(files);
      res.status(400).json({ error: 'Student semester is missing from your profile.' });
      return;
    }

    try {
      const createdId = db.transaction(() => {
        const complaintCode = generateComplaintCode();
        // Department & semester are taken strictly from the authenticated student's profile
        const info = db
          .prepare(
            `INSERT INTO complaints (
               complaint_code, student_id, category_id, category_name,
               subject, description, department, semester, status, assigned_department
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)`
          )
          .run(
            complaintCode,
            student.id,
            category.id,
            category.name,
            subject,
            description,
            student.department,
            student.semester,
            student.department
          );

        const complaintId = Number(info.lastInsertRowid);

        const attStmt = db.prepare(
          `INSERT INTO complaint_attachments (id, complaint_id, stored_filename, anonymized_label, mime_type, size_bytes)
           VALUES (?, ?, ?, ?, ?, ?)`
        );
        files.forEach((file, index) => {
          const ext = ALLOWED_MIME_EXT[file.mimetype] || '.bin';
          const anonymizedLabel = `evidence_${index + 1}${ext}`;
          attStmt.run(
            crypto.randomUUID(),
            complaintId,
            path.basename(file.filename),
            anonymizedLabel,
            file.mimetype,
            file.size
          );
        });

        db.prepare(
          `INSERT INTO complaint_updates (complaint_id, actor_role, actor_label, previous_status, new_status, note)
           VALUES (?, 'system', 'Complaint Registry', NULL, 'Submitted', ?)`
        ).run(
          complaintId,
          'Complaint submitted securely. Student identity is masked from faculty review.'
        );

        db.prepare(
          `INSERT INTO notifications (user_id, complaint_id, complaint_code, title, message)
           VALUES (?, ?, ?, ?, ?)`
        ).run(
          student.id,
          complaintId,
          complaintCode,
          `Complaint ${complaintCode} Submitted`,
          `Your complaint "${subject}" has been logged under ${category.name}.`
        );

        return complaintId;
      })();

      const row = db
        .prepare(
          `SELECT id, complaint_code, category_id, category_name, subject, description,
                  department, semester, status, rejection_reason, assigned_department,
                  feedback_rating, feedback_comment, feedback_submitted_at,
                  created_at, updated_at
           FROM complaints
           WHERE id = ?`
        )
        .get(createdId) as { id: number };

      const [complaint] = attachDetailsToComplaints([row]);
      res.status(201).json({ complaint });
    } catch {
      removeUploadedFiles(files);
      res.status(500).json({ error: 'Unable to submit complaint. Please try again.' });
    }
  }
);

app.post(
  '/api/student/complaints/:code/feedback',
  requireAuth,
  requireRole('student'),
  (req: AuthenticatedRequest, res: Response) => {
    const code = String(req.params.code || '').trim();
    const ratingNum = Number(req.body?.rating);
    const commentRaw = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      res.status(400).json({ error: 'Rating must be a whole number from 1 to 5 stars.' });
      return;
    }

    if (commentRaw.length > 1000) {
      res.status(400).json({ error: 'Feedback comment must not exceed 1000 characters.' });
      return;
    }

    const existing = db
      .prepare(
        `SELECT id, complaint_code, status, feedback_rating
         FROM complaints
         WHERE complaint_code = ? AND student_id = ?`
      )
      .get(code, req.user!.id) as
      | {
          id: number;
          complaint_code: string;
          status: ComplaintStatus;
          feedback_rating: number | null;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    if (existing.status !== 'Resolved') {
      res.status(400).json({
        error: 'Feedback and rating can only be submitted once a complaint is Resolved.',
      });
      return;
    }

    if (existing.feedback_rating !== null) {
      res.status(409).json({
        error: 'Feedback has already been submitted for this resolved complaint.',
      });
      return;
    }

    const finalComment = commentRaw.length > 0 ? commentRaw : null;

    db.transaction(() => {
      db.prepare(
        `UPDATE complaints
         SET feedback_rating = ?,
             feedback_comment = ?,
             feedback_submitted_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(ratingNum, finalComment, existing.id);

      const noteText = finalComment
        ? `Student rated resolution ${ratingNum}/5: "${finalComment}"`
        : `Student rated resolution ${ratingNum}/5.`;

      db.prepare(
        `INSERT INTO complaint_updates (complaint_id, actor_role, actor_label, previous_status, new_status, note)
         VALUES (?, 'system', 'Student Feedback', 'Resolved', 'Resolved', ?)`
      ).run(existing.id, noteText);
    })();

    const updatedRow = db
      .prepare(
        `SELECT id, complaint_code, category_id, category_name, subject, description,
                department, semester, status, rejection_reason, assigned_department,
                feedback_rating, feedback_comment, feedback_submitted_at,
                created_at, updated_at
         FROM complaints
         WHERE id = ?`
      )
      .get(existing.id) as { id: number };

    const [complaint] = attachDetailsToComplaints([updatedRow]);
    res.json({ complaint });
  }
);

app.get(
  '/api/student/notifications',
  requireAuth,
  requireRole('student'),
  (req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, complaint_id, complaint_code, title, message, is_read, created_at
         FROM notifications
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 50`
      )
      .all(req.user!.id);
    const unread = (
      db
        .prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0')
        .get(req.user!.id) as { count: number }
    ).count;

    res.json({ notifications: rows, unreadCount: unread });
  }
);

app.patch(
  '/api/student/notifications/:id/read',
  requireAuth,
  requireRole('student'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
      id,
      req.user!.id
    );
    res.json({ ok: true });
  }
);

app.patch(
  '/api/student/notifications/read-all',
  requireAuth,
  requireRole('student'),
  (req: AuthenticatedRequest, res: Response) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ ok: true });
  }
);

// ---------------- Faculty Endpoints (STRICT ANONYMITY ENFORCED) ----------------

app.get(
  '/api/faculty/stats',
  requireAuth,
  requireRole('faculty'),
  (_req: AuthenticatedRequest, res: Response) => {
    const stats = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'Submitted' THEN 1 ELSE 0 END) AS new_count,
           SUM(CASE WHEN status IN ('Under Review', 'In Progress') THEN 1 ELSE 0 END) AS pending_count,
           SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_count,
           SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_count
         FROM complaints`
      )
      .get() as Record<string, number | null>;

    res.json({
      stats: {
        total: stats.total ?? 0,
        new_count: stats.new_count ?? 0,
        pending_count: stats.pending_count ?? 0,
        resolved_count: stats.resolved_count ?? 0,
        rejected_count: stats.rejected_count ?? 0,
      },
    });
  }
);

app.get(
  '/api/faculty/complaints',
  requireAuth,
  requireRole('faculty'),
  (req: AuthenticatedRequest, res: Response) => {
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const semester = req.query.semester ? Number(req.query.semester) : 0;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : 0;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    // PRIVACY GUARANTEE: Query NEVER selects student_id or joins student identity columns.
    let sql = `
      SELECT id, complaint_code, category_id, category_name, subject, description,
             department, semester, status, rejection_reason, assigned_department,
             feedback_rating, feedback_comment, feedback_submitted_at,
             created_at, updated_at
      FROM complaints
      WHERE 1=1
    `;
    const params: Array<string | number> = [];

    if (department && DEPARTMENTS.includes(department)) {
      sql += ' AND department = ?';
      params.push(department);
    }
    if (Number.isInteger(semester) && semester >= 1 && semester <= 8) {
      sql += ' AND semester = ?';
      params.push(semester);
    }
    if (Number.isInteger(categoryId) && categoryId > 0) {
      sql += ' AND category_id = ?';
      params.push(categoryId);
    }
    if (status && COMPLAINT_STATUSES.includes(status as ComplaintStatus)) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (complaint_code LIKE ? OR subject LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like);
    }

    sql += ' ORDER BY id DESC';

    const rows = db.prepare(sql).all(...params) as Array<{ id: number }>;
    res.json({ complaints: attachDetailsToComplaints(rows) });
  }
);

app.patch(
  '/api/faculty/complaints/:code/status',
  requireAuth,
  requireRole('faculty'),
  (req: AuthenticatedRequest, res: Response) => {
    const code = String(req.params.code || '').trim();
    const newStatus = req.body?.status as ComplaintStatus;
    const note = sanitizeText(req.body?.note, 5, 2000);
    const rejectionReason = sanitizeText(req.body?.rejectionReason, 5, 500);

    const allowedFacultyTargets: ComplaintStatus[] = [
      'Under Review',
      'In Progress',
      'Resolved',
      'Rejected',
    ];

    if (!allowedFacultyTargets.includes(newStatus)) {
      res.status(400).json({
        error: 'Status must be Under Review, In Progress, Resolved, or Rejected.',
      });
      return;
    }

    if (!note) {
      res.status(400).json({
        error: 'Please enter a response or resolution note (5–2000 characters).',
      });
      return;
    }

    if (newStatus === 'Rejected' && !rejectionReason) {
      res.status(400).json({
        error: 'A clear rejection reason (5–500 characters) is required when rejecting a complaint.',
      });
      return;
    }

    const existing = db
      .prepare(
        `SELECT id, complaint_code, student_id, subject, status
         FROM complaints
         WHERE complaint_code = ?`
      )
      .get(code) as
      | {
          id: number;
          complaint_code: string;
          student_id: number;
          subject: string;
          status: ComplaintStatus;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.transaction(() => {
      db.prepare(
        `UPDATE complaints
         SET status = ?,
             rejection_reason = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        newStatus,
        newStatus === 'Rejected' ? rejectionReason : null,
        existing.id
      );

      db.prepare(
        `INSERT INTO complaint_updates (complaint_id, actor_role, actor_label, previous_status, new_status, note)
         VALUES (?, 'faculty', ?, ?, ?, ?)`
      ).run(
        existing.id,
        `Faculty Review (${req.user!.department})`,
        existing.status,
        newStatus,
        newStatus === 'Rejected' ? `${note} (Reason: ${rejectionReason})` : note
      );

      db.prepare(
        `INSERT INTO notifications (user_id, complaint_id, complaint_code, title, message)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        existing.student_id,
        existing.id,
        existing.complaint_code,
        `Status Updated: ${newStatus}`,
        `Complaint ${existing.complaint_code} ("${existing.subject}") changed from ${existing.status} to ${newStatus}. Note: ${note}`
      );
    })();

    // Return strictly anonymized complaint object
    const updatedRow = db
      .prepare(
        `SELECT id, complaint_code, category_id, category_name, subject, description,
                department, semester, status, rejection_reason, assigned_department,
                feedback_rating, feedback_comment, feedback_submitted_at,
                created_at, updated_at
         FROM complaints
         WHERE id = ?`
      )
      .get(existing.id) as { id: number };

    const [complaint] = attachDetailsToComplaints([updatedRow]);
    res.json({ complaint });
  }
);

// ---------------- Admin Endpoints (Full Oversight & Governance) ----------------

app.get(
  '/api/admin/complaints',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const semester = req.query.semester ? Number(req.query.semester) : 0;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : 0;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    let sql = `
      SELECT c.id, c.complaint_code, c.category_id, c.category_name, c.subject, c.description,
             c.department, c.semester, c.status, c.rejection_reason,
             c.assigned_faculty_id, c.assigned_department,
             c.feedback_rating, c.feedback_comment, c.feedback_submitted_at,
             c.created_at, c.updated_at,
             c.student_id,
             s.name AS student_name, s.usn AS student_usn, s.email AS student_email,
             f.name AS assigned_faculty_name
      FROM complaints c
      JOIN users s ON s.id = c.student_id
      LEFT JOIN users f ON f.id = c.assigned_faculty_id
      WHERE 1=1
    `;
    const params: Array<string | number> = [];

    if (department && DEPARTMENTS.includes(department)) {
      sql += ' AND c.department = ?';
      params.push(department);
    }
    if (Number.isInteger(semester) && semester >= 1 && semester <= 8) {
      sql += ' AND c.semester = ?';
      params.push(semester);
    }
    if (Number.isInteger(categoryId) && categoryId > 0) {
      sql += ' AND c.category_id = ?';
      params.push(categoryId);
    }
    if (status && COMPLAINT_STATUSES.includes(status as ComplaintStatus)) {
      sql += ' AND c.status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (c.complaint_code LIKE ? OR c.subject LIKE ? OR s.name LIKE ? OR s.usn LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    sql += ' ORDER BY c.id DESC';

    const rows = db.prepare(sql).all(...params) as Array<{ id: number }>;
    res.json({ complaints: attachDetailsToComplaints(rows) });
  }
);

app.patch(
  '/api/admin/complaints/:code/assign',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const code = String(req.params.code || '').trim();
    const assignedDepartment =
      typeof req.body?.assignedDepartment === 'string'
        ? req.body.assignedDepartment.trim()
        : '';
    const facultyIdRaw = req.body?.assignedFacultyId;
    const assignedFacultyId =
      facultyIdRaw === null || facultyIdRaw === '' || facultyIdRaw === undefined
        ? null
        : Number(facultyIdRaw);

    if (assignedDepartment && !DEPARTMENTS.includes(assignedDepartment)) {
      res.status(400).json({ error: 'Invalid assigned department.' });
      return;
    }

    let facultyName: string | null = null;
    if (assignedFacultyId !== null) {
      if (!Number.isInteger(assignedFacultyId) || assignedFacultyId <= 0) {
        res.status(400).json({ error: 'Invalid faculty ID.' });
        return;
      }
      const facultyUser = db
        .prepare("SELECT id, name, department FROM users WHERE id = ? AND role = 'faculty' AND is_active = 1")
        .get(assignedFacultyId) as { id: number; name: string; department: string } | undefined;
      if (!facultyUser) {
        res.status(404).json({ error: 'Active faculty member not found.' });
        return;
      }
      facultyName = facultyUser.name;
    }

    const existing = db
      .prepare('SELECT id, complaint_code, student_id, subject, status, department FROM complaints WHERE complaint_code = ?')
      .get(code) as
      | {
          id: number;
          complaint_code: string;
          student_id: number;
          subject: string;
          status: ComplaintStatus;
          department: string;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const targetDept = assignedDepartment || existing.department;
    const nextStatus: ComplaintStatus =
      existing.status === 'Submitted' ? 'Under Review' : existing.status;

    db.transaction(() => {
      db.prepare(
        `UPDATE complaints
         SET assigned_faculty_id = ?,
             assigned_department = ?,
             status = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(assignedFacultyId, targetDept, nextStatus, existing.id);

      const note = facultyName
        ? `Assigned to ${facultyName} (${targetDept}) by Administration.`
        : `Routed to ${targetDept} by Administration.`;

      db.prepare(
        `INSERT INTO complaint_updates (complaint_id, actor_role, actor_label, previous_status, new_status, note)
         VALUES (?, 'admin', 'Administration', ?, ?, ?)`
      ).run(existing.id, existing.status, nextStatus, note);

      db.prepare(
        `INSERT INTO notifications (user_id, complaint_id, complaint_code, title, message)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        existing.student_id,
        existing.id,
        existing.complaint_code,
        nextStatus !== existing.status
          ? `Complaint ${existing.complaint_code} Under Review`
          : `Complaint ${existing.complaint_code} Assigned`,
        `Your complaint "${existing.subject}" has been routed to ${targetDept} for review.`
      );
    })();

    res.json({ ok: true });
  }
);

app.patch(
  '/api/admin/complaints/:code/status',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const code = String(req.params.code || '').trim();
    const newStatus = req.body?.status as ComplaintStatus;
    const note = sanitizeText(req.body?.note, 5, 2000);
    const rejectionReason = sanitizeText(req.body?.rejectionReason, 5, 500);

    if (!COMPLAINT_STATUSES.includes(newStatus)) {
      res.status(400).json({ error: 'Invalid complaint status.' });
      return;
    }
    if (!note) {
      res.status(400).json({ error: 'Administrative note must be 5–2000 characters.' });
      return;
    }
    if (newStatus === 'Rejected' && !rejectionReason) {
      res.status(400).json({ error: 'Rejection reason is required when setting status to Rejected.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, complaint_code, student_id, subject, status FROM complaints WHERE complaint_code = ?')
      .get(code) as
      | {
          id: number;
          complaint_code: string;
          student_id: number;
          subject: string;
          status: ComplaintStatus;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.transaction(() => {
      db.prepare(
        `UPDATE complaints
         SET status = ?,
             rejection_reason = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        newStatus,
        newStatus === 'Rejected' ? rejectionReason : null,
        existing.id
      );

      db.prepare(
        `INSERT INTO complaint_updates (complaint_id, actor_role, actor_label, previous_status, new_status, note)
         VALUES (?, 'admin', 'Administration', ?, ?, ?)`
      ).run(
        existing.id,
        existing.status,
        newStatus,
        newStatus === 'Rejected' ? `${note} (Reason: ${rejectionReason})` : note
      );

      db.prepare(
        `INSERT INTO notifications (user_id, complaint_id, complaint_code, title, message)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        existing.student_id,
        existing.id,
        existing.complaint_code,
        `Status Updated: ${newStatus}`,
        `Administration updated complaint ${existing.complaint_code} to ${newStatus}. Note: ${note}`
      );
    })();

    res.json({ ok: true });
  }
);

app.get(
  '/api/admin/users',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    let sql = `
      SELECT id, role, name, usn, email, department, semester, is_active, created_at
      FROM users
      WHERE 1=1
    `;
    const params: string[] = [];
    if (roleFilter && ['student', 'faculty', 'admin'].includes(roleFilter)) {
      sql += ' AND role = ?';
      params.push(roleFilter);
    }
    sql += ' ORDER BY id DESC';
    const users = db.prepare(sql).all(...params);
    res.json({ users });
  }
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const role = req.body?.role as UserRole;
    const name = sanitizeText(req.body?.name, 2, 100);
    const emailRaw = req.body?.email;
    const password = req.body?.password;
    const department = req.body?.department;
    const usnRaw = req.body?.usn;
    const semesterRaw = req.body?.semester;

    if (!['student', 'faculty', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Role must be student, faculty, or admin.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Full name must be 2–100 characters.' });
      return;
    }
    if (!isValidEmail(emailRaw)) {
      res.status(400).json({ error: 'Valid college email is required.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be 8–128 characters.' });
      return;
    }
    if (typeof department !== 'string' || !DEPARTMENTS.includes(department)) {
      res.status(400).json({ error: 'Please select a valid department.' });
      return;
    }

    let usn: string | null = null;
    let semester: number | null = null;
    if (role === 'student') {
      if (!isValidUsn(usnRaw)) {
        res.status(400).json({ error: 'USN is required for student accounts (4–20 alphanumeric chars).' });
        return;
      }
      const semNum = Number(semesterRaw);
      if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
        res.status(400).json({ error: 'Semester (1–8) is required for student accounts.' });
        return;
      }
      usn = usnRaw.trim().toUpperCase();
      semester = semNum;
    }

    const email = emailRaw.trim().toLowerCase();
    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existingEmail) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (usn) {
      const existingUsn = db.prepare('SELECT id FROM users WHERE usn = ?').get(usn);
      if (existingUsn) {
        res.status(409).json({ error: 'An account with this USN already exists.' });
        return;
      }
    }

    const passwordHash = hashPassword(password);
    const info = db
      .prepare(
        `INSERT INTO users (role, name, usn, email, password_hash, department, semester)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(role, name, usn, email, passwordHash, department, semester);

    const user = db
      .prepare(
        `SELECT id, role, name, usn, email, department, semester, is_active, created_at
         FROM users WHERE id = ?`
      )
      .get(info.lastInsertRowid);

    res.status(201).json({ user });
  }
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, role, department, is_active FROM users WHERE id = ?')
      .get(targetId) as
      | { id: number; role: UserRole; department: string; is_active: number }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const nextRole = (req.body?.role ?? existing.role) as UserRole;
    const nextActive =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    const nextDept =
      typeof req.body?.department === 'string' && DEPARTMENTS.includes(req.body.department)
        ? req.body.department
        : existing.department;

    if (!['student', 'faculty', 'admin'].includes(nextRole)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }

    if (targetId === req.user!.id && (nextActive === 0 || nextRole !== 'admin')) {
      res.status(400).json({
        error: 'You cannot deactivate or demote your own administrator account.',
      });
      return;
    }

    db.prepare(
      'UPDATE users SET role = ?, department = ?, is_active = ? WHERE id = ?'
    ).run(nextRole, nextDept, nextActive, targetId);

    const updated = db
      .prepare(
        `SELECT id, role, name, usn, email, department, semester, is_active, created_at
         FROM users WHERE id = ?`
      )
      .get(targetId);

    res.json({ user: updated });
  }
);

app.get(
  '/api/admin/categories',
  requireAuth,
  requireRole('admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT c.id, c.name, c.description, c.is_active,
                COUNT(comp.id) AS complaint_count
         FROM categories c
         LEFT JOIN complaints comp ON comp.category_id = c.id
         GROUP BY c.id
         ORDER BY c.id ASC`
      )
      .all();
    res.json({ categories: rows });
  }
);

app.post(
  '/api/admin/categories',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const name = sanitizeText(req.body?.name, 3, 80);
    const description = sanitizeText(req.body?.description, 0, 300) ?? '';
    if (!name) {
      res.status(400).json({ error: 'Category name must be 3–80 characters.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?)')
      .get(name);
    if (dup) {
      res.status(409).json({ error: 'A category with this name already exists.' });
      return;
    }

    const info = db
      .prepare('INSERT INTO categories (name, description) VALUES (?, ?)')
      .run(name, description);
    const category = db
      .prepare('SELECT id, name, description, is_active FROM categories WHERE id = ?')
      .get(info.lastInsertRowid);
    res.status(201).json({ category });
  }
);

app.patch(
  '/api/admin/categories/:id',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, name, description, is_active FROM categories WHERE id = ?')
      .get(id) as
      | { id: number; name: string; description: string; is_active: number }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }

    const nextActive =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    const nextName =
      req.body?.name !== undefined ? sanitizeText(req.body.name, 3, 80) : existing.name;
    const nextDesc =
      req.body?.description !== undefined
        ? sanitizeText(req.body.description, 0, 300)
        : existing.description;

    if (!nextName || nextDesc === null) {
      res.status(400).json({ error: 'Invalid category name or description.' });
      return;
    }

    db.prepare(
      'UPDATE categories SET name = ?, description = ?, is_active = ? WHERE id = ?'
    ).run(nextName, nextDesc, nextActive, id);

    const updated = db
      .prepare('SELECT id, name, description, is_active FROM categories WHERE id = ?')
      .get(id);
    res.json({ category: updated });
  }
);

app.get(
  '/api/admin/reports/department-summary',
  requireAuth,
  requireRole('admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    const departments = db
      .prepare(
        `SELECT
           department,
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'Submitted' THEN 1 ELSE 0 END) AS submitted,
           SUM(CASE WHEN status = 'Under Review' THEN 1 ELSE 0 END) AS under_review,
           SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
           SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved,
           SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected,
           AVG(CASE WHEN feedback_rating IS NOT NULL THEN feedback_rating END) AS avg_rating
         FROM complaints
         GROUP BY department
         ORDER BY total DESC, department ASC`
      )
      .all() as Array<{
      department: string;
      total: number;
      submitted: number;
      under_review: number;
      in_progress: number;
      resolved: number;
      rejected: number;
      avg_rating: number | null;
    }>;

    const departmentRows = departments.map((row) => ({
      ...row,
      resolution_rate:
        row.total > 0 ? Math.round((row.resolved / row.total) * 100) : 0,
      avg_rating:
        row.avg_rating !== null ? Math.round(row.avg_rating * 10) / 10 : null,
    }));

    const categoryRows = db
      .prepare(
        `SELECT
           category_name,
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved,
           SUM(CASE WHEN status IN ('Submitted', 'Under Review', 'In Progress') THEN 1 ELSE 0 END) AS pending
         FROM complaints
         GROUP BY category_name
         ORDER BY total DESC`
      )
      .all();

    res.json({ departmentRows, categoryRows });
  }
);

app.get(
  '/api/admin/reports/export-csv',
  requireAuth,
  requireRole('admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT c.complaint_code, c.category_name, c.subject, c.department, c.semester,
                c.status, c.assigned_department, c.feedback_rating, c.feedback_comment,
                c.created_at, c.updated_at,
                s.name AS student_name, s.usn AS student_usn
         FROM complaints c
         JOIN users s ON s.id = c.student_id
         ORDER BY c.id DESC`
      )
      .all() as Array<Record<string, string | number | null>>;

    const headers = [
      'Complaint ID',
      'Category',
      'Subject',
      'Department',
      'Semester',
      'Status',
      'Assigned Department',
      'Feedback Rating',
      'Feedback Comment',
      'Student Name',
      'Student USN',
      'Submitted At',
      'Updated At',
    ];

    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        [
          r.complaint_code,
          r.category_name,
          r.subject,
          r.department,
          r.semester,
          r.status,
          r.assigned_department,
          r.feedback_rating,
          r.feedback_comment,
          r.student_name,
          r.student_usn,
          r.created_at,
          r.updated_at,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="department_complaint_report.csv"'
    );
    res.send(csvLines.join('\r\n'));
  }
);

// ---------------- Secure Attachment Serving ----------------

app.get(
  '/api/attachments/:id',
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    const attId = String(req.params.id || '').trim();
    const row = db
      .prepare(
        `SELECT a.id, a.stored_filename, a.anonymized_label, a.mime_type, c.student_id
         FROM complaint_attachments a
         JOIN complaints c ON c.id = a.complaint_id
         WHERE a.id = ?`
      )
      .get(attId) as
      | {
          id: string;
          stored_filename: string;
          anonymized_label: string;
          mime_type: string;
          student_id: number;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }

    const user = req.user!;
    if (user.role === 'student' && row.student_id !== user.id) {
      res.status(403).json({ error: 'Access denied to this attachment.' });
      return;
    }

    const safeName = path.basename(row.stored_filename);
    const resolvedPath = path.resolve(UPLOAD_DIR, safeName);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Attachment file is unavailable.' });
      return;
    }

    res.setHeader('Content-Type', row.mime_type);
    // Serves strictly under anonymized label so faculty never sees student filename
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${row.anonymized_label}"`
    );
    res.sendFile(resolvedPath);
  }
);

// ---------------- Frontend Serving (Vite Dev or Production Dist) ----------------

async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.resolve(distDir, 'index.html');
  const isDev =
    process.env.npm_lifecycle_event === 'dev' ||
    process.env.NODE_ENV === 'development' ||
    !fs.existsSync(distIndex);

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Complaint Management System listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
