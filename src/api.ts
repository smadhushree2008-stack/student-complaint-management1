import type {
  AdminComplaint,
  AnonymousComplaint,
  AuthUser,
  Category,
  CategoryReportRow,
  ComplaintStatus,
  DepartmentReportRow,
  FacultyStats,
  NotificationItem,
  UserRole,
} from './types';

export interface SetupStatus {
  adminConfigured: boolean;
  facultyCount: number;
  studentCount: number;
  envBootstrapActive: boolean;
}

async function handleResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }
    return data as T;
  }
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return {} as T;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function getSetupStatus(): Promise<SetupStatus> {
  const res = await fetch('/api/auth/setup-status');
  return handleResponse<SetupStatus>(res);
}

export async function setupInitialAdmin(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/setup-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<{ token: string; user: AuthUser }>(res);
}

export async function getPublicCategories(): Promise<Category[]> {
  const res = await fetch('/api/categories');
  const data = await handleResponse<{ categories: Category[] }>(res);
  return data.categories;
}

export async function registerStudent(payload: {
  name: string;
  usn: string;
  email: string;
  password: string;
  department: string;
  semester: number;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register-student', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<{ token: string; user: AuthUser }>(res);
}

export async function registerFaculty(payload: {
  name: string;
  email: string;
  password: string;
  department: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register-faculty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<{ token: string; user: AuthUser }>(res);
}

export async function loginUser(payload: {
  email: string;
  password: string;
  expectedRole?: UserRole;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<{ token: string; user: AuthUser }>(res);
}

// ---------------- Student API ----------------

export async function fetchStudentComplaints(
  token: string,
  filters?: { search?: string; status?: string }
): Promise<AnonymousComplaint[]> {
  const params = new URLSearchParams();
  if (filters?.search) params.set('search', filters.search);
  if (filters?.status) params.set('status', filters.status);
  const qs = params.toString();
  const res = await fetch(`/api/student/complaints${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(token),
  });
  const data = await handleResponse<{ complaints: AnonymousComplaint[] }>(res);
  return data.complaints;
}

export async function submitStudentComplaint(
  token: string,
  payload: {
    categoryId: number;
    subject: string;
    description: string;
    files: File[];
  }
): Promise<AnonymousComplaint> {
  const form = new FormData();
  form.append('categoryId', String(payload.categoryId));
  form.append('subject', payload.subject);
  form.append('description', payload.description);
  for (const file of payload.files) {
    form.append('attachments', file);
  }
  const res = await fetch('/api/student/complaints', {
    method: 'POST',
    headers: authHeaders(token),
    body: form,
  });
  const data = await handleResponse<{ complaint: AnonymousComplaint }>(res);
  return data.complaint;
}

export async function submitComplaintFeedback(
  token: string,
  complaintCode: string,
  payload: { rating: number; comment: string }
): Promise<AnonymousComplaint> {
  const res = await fetch(
    `/api/student/complaints/${encodeURIComponent(complaintCode)}/feedback`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  const data = await handleResponse<{ complaint: AnonymousComplaint }>(res);
  return data.complaint;
}

export async function fetchStudentNotifications(token: string): Promise<{
  notifications: NotificationItem[];
  unreadCount: number;
}> {
  const res = await fetch('/api/student/notifications', {
    headers: authHeaders(token),
  });
  return handleResponse<{ notifications: NotificationItem[]; unreadCount: number }>(res);
}

export async function markNotificationRead(token: string, id: number): Promise<void> {
  const res = await fetch(`/api/student/notifications/${id}/read`, {
    method: 'PATCH',
    headers: authHeaders(token),
  });
  await handleResponse<{ ok: boolean }>(res);
}

export async function markAllNotificationsRead(token: string): Promise<void> {
  const res = await fetch('/api/student/notifications/read-all', {
    method: 'PATCH',
    headers: authHeaders(token),
  });
  await handleResponse<{ ok: boolean }>(res);
}

// ---------------- Faculty API ----------------

export async function fetchFacultyStats(token: string): Promise<FacultyStats> {
  const res = await fetch('/api/faculty/stats', {
    headers: authHeaders(token),
  });
  const data = await handleResponse<{ stats: FacultyStats }>(res);
  return data.stats;
}

export async function fetchFacultyComplaints(
  token: string,
  filters?: {
    department?: string;
    semester?: string;
    categoryId?: string;
    status?: string;
    search?: string;
  }
): Promise<AnonymousComplaint[]> {
  const params = new URLSearchParams();
  if (filters?.department) params.set('department', filters.department);
  if (filters?.semester) params.set('semester', filters.semester);
  if (filters?.categoryId) params.set('categoryId', filters.categoryId);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.search) params.set('search', filters.search);
  const qs = params.toString();
  const res = await fetch(`/api/faculty/complaints${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(token),
  });
  const data = await handleResponse<{ complaints: AnonymousComplaint[] }>(res);
  return data.complaints;
}

export async function updateFacultyComplaintStatus(
  token: string,
  complaintCode: string,
  payload: {
    status: ComplaintStatus;
    note: string;
    rejectionReason?: string;
  }
): Promise<AnonymousComplaint> {
  const res = await fetch(
    `/api/faculty/complaints/${encodeURIComponent(complaintCode)}/status`,
    {
      method: 'PATCH',
      headers: {
        ...authHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  const data = await handleResponse<{ complaint: AnonymousComplaint }>(res);
  return data.complaint;
}

// ---------------- Admin API ----------------

export async function fetchAdminComplaints(
  token: string,
  filters?: {
    department?: string;
    semester?: string;
    categoryId?: string;
    status?: string;
    search?: string;
  }
): Promise<AdminComplaint[]> {
  const params = new URLSearchParams();
  if (filters?.department) params.set('department', filters.department);
  if (filters?.semester) params.set('semester', filters.semester);
  if (filters?.categoryId) params.set('categoryId', filters.categoryId);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.search) params.set('search', filters.search);
  const qs = params.toString();
  const res = await fetch(`/api/admin/complaints${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(token),
  });
  const data = await handleResponse<{ complaints: AdminComplaint[] }>(res);
  return data.complaints;
}

export async function assignAdminComplaint(
  token: string,
  complaintCode: string,
  payload: { assignedDepartment?: string; assignedFacultyId?: number | null }
): Promise<void> {
  const res = await fetch(
    `/api/admin/complaints/${encodeURIComponent(complaintCode)}/assign`,
    {
      method: 'PATCH',
      headers: {
        ...authHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  await handleResponse<{ ok: boolean }>(res);
}

export async function updateAdminComplaintStatus(
  token: string,
  complaintCode: string,
  payload: { status: ComplaintStatus; note: string; rejectionReason?: string }
): Promise<void> {
  const res = await fetch(
    `/api/admin/complaints/${encodeURIComponent(complaintCode)}/status`,
    {
      method: 'PATCH',
      headers: {
        ...authHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  await handleResponse<{ ok: boolean }>(res);
}

export async function fetchAdminUsers(
  token: string,
  role?: string
): Promise<AuthUser[]> {
  const qs = role ? `?role=${encodeURIComponent(role)}` : '';
  const res = await fetch(`/api/admin/users${qs}`, {
    headers: authHeaders(token),
  });
  const data = await handleResponse<{ users: AuthUser[] }>(res);
  return data.users;
}

export async function createAdminUser(
  token: string,
  payload: {
    role: UserRole;
    name: string;
    email: string;
    password: string;
    department: string;
    usn?: string;
    semester?: number;
  }
): Promise<AuthUser> {
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<{ user: AuthUser }>(res);
  return data.user;
}

export async function updateAdminUser(
  token: string,
  userId: number,
  payload: { role?: UserRole; department?: string; is_active?: boolean }
): Promise<AuthUser> {
  const res = await fetch(`/api/admin/users/${userId}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<{ user: AuthUser }>(res);
  return data.user;
}

export async function fetchAdminCategories(token: string): Promise<Category[]> {
  const res = await fetch('/api/admin/categories', {
    headers: authHeaders(token),
  });
  const data = await handleResponse<{ categories: Category[] }>(res);
  return data.categories;
}

export async function createAdminCategory(
  token: string,
  payload: { name: string; description: string }
): Promise<Category> {
  const res = await fetch('/api/admin/categories', {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<{ category: Category }>(res);
  return data.category;
}

export async function updateAdminCategory(
  token: string,
  id: number,
  payload: { name?: string; description?: string; is_active?: boolean }
): Promise<Category> {
  const res = await fetch(`/api/admin/categories/${id}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<{ category: Category }>(res);
  return data.category;
}

export async function fetchDepartmentReports(token: string): Promise<{
  departmentRows: DepartmentReportRow[];
  categoryRows: CategoryReportRow[];
}> {
  const res = await fetch('/api/admin/reports/department-summary', {
    headers: authHeaders(token),
  });
  return handleResponse<{
    departmentRows: DepartmentReportRow[];
    categoryRows: CategoryReportRow[];
  }>(res);
}

export async function downloadAdminReportCsv(token: string): Promise<void> {
  const res = await fetch('/api/admin/reports/export-csv', {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error('Failed to export CSV report.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'department_complaint_report.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchAuthenticatedAttachmentBlob(
  token: string,
  attachmentId: string
): Promise<string> {
  const res = await fetch(`/api/attachments/${encodeURIComponent(attachmentId)}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error('Unable to load attachment.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
