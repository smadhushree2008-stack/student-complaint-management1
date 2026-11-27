export type UserRole = 'student' | 'faculty' | 'admin';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'In Progress'
  | 'Resolved'
  | 'Rejected';

export const COMPLAINT_STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
];

export const DEPARTMENTS: string[] = [
  'Computer Science & Engineering',
  'Information Science & Engineering',
  'Electronics & Communication',
  'Electrical & Electronics',
  'Mechanical Engineering',
  'Civil Engineering',
  'Artificial Intelligence & ML',
  'Administration & Facilities',
];

export const STUDENT_DEPARTMENTS: string[] = DEPARTMENTS.filter(
  (d) => d !== 'Administration & Facilities'
);

export const SEMESTERS: number[] = [1, 2, 3, 4, 5, 6, 7, 8];

export interface AuthUser {
  id: number;
  role: UserRole;
  name: string;
  usn: string | null;
  email: string;
  department: string;
  semester: number | null;
  is_active: number;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  description: string;
  is_active: number;
  complaint_count?: number;
}

export interface ComplaintAttachment {
  id: string;
  label: string;
  mime_type: string;
  size_bytes: number;
}

export interface ComplaintUpdate {
  id: number;
  actor_role: 'faculty' | 'admin' | 'system';
  actor_label: string;
  previous_status: string | null;
  new_status: ComplaintStatus;
  note: string;
  created_at: string;
}

export interface AnonymousComplaint {
  id: number;
  complaint_code: string;
  category_id: number;
  category_name: string;
  subject: string;
  description: string;
  department: string;
  semester: number;
  status: ComplaintStatus;
  rejection_reason: string | null;
  assigned_department: string | null;
  feedback_rating: number | null;
  feedback_comment: string | null;
  feedback_submitted_at: string | null;
  created_at: string;
  updated_at: string;
  attachments: ComplaintAttachment[];
  updates: ComplaintUpdate[];
}

export interface AdminComplaint extends AnonymousComplaint {
  student_id: number;
  student_name: string;
  student_usn: string | null;
  student_email: string;
  assigned_faculty_id: number | null;
  assigned_faculty_name: string | null;
}

export interface NotificationItem {
  id: number;
  complaint_id: number | null;
  complaint_code: string | null;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface FacultyStats {
  total: number;
  new_count: number;
  pending_count: number;
  resolved_count: number;
  rejected_count: number;
}

export interface DepartmentReportRow {
  department: string;
  total: number;
  submitted: number;
  under_review: number;
  in_progress: number;
  resolved: number;
  rejected: number;
  resolution_rate: number;
  avg_rating: number | null;
}

export interface CategoryReportRow {
  category_name: string;
  total: number;
  resolved: number;
  pending: number;
}
