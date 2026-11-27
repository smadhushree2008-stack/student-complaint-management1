import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  ClipboardList,
  Download,
  FolderKanban,
  LogOut,
  Menu,
  Plus,
  Search,
  Star,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  assignAdminComplaint,
  createAdminCategory,
  createAdminUser,
  downloadAdminReportCsv,
  fetchAdminCategories,
  fetchAdminComplaints,
  fetchAdminUsers,
  fetchDepartmentReports,
  updateAdminCategory,
  updateAdminComplaintStatus,
  updateAdminUser,
} from '../api';
import {
  COMPLAINT_STATUSES,
  DEPARTMENTS,
  SEMESTERS,
  STUDENT_DEPARTMENTS,
} from '../types';
import type {
  AdminComplaint,
  AuthUser,
  Category,
  CategoryReportRow,
  ComplaintStatus,
  DepartmentReportRow,
  UserRole,
} from '../types';
import { AttachmentList } from './AttachmentViewer';
import { formatDateTime, StatusTag } from './StatusTag';

type AdminTab = 'complaints' | 'users' | 'reports' | 'categories';

interface AdminDashboardProps {
  token: string;
  user: AuthUser;
  onLogout: () => void;
}

const COLLEGE_CREST_URL = '/assets/aistudio/image_1977d16e.png';

export function AdminDashboard({
  token,
  user,
  onLogout,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('complaints');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [complaints, setComplaints] = useState<AdminComplaint[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [deptReports, setDeptReports] = useState<DepartmentReportRow[]>([]);
  const [catReports, setCatReports] = useState<CategoryReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Complaint filters
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [semFilter, setSemFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Selected complaint modal
  const [selectedComplaint, setSelectedComplaint] =
    useState<AdminComplaint | null>(null);
  const [assignDept, setAssignDept] = useState('');
  const [assignFacultyId, setAssignFacultyId] = useState<string>('');
  const [nextStatus, setNextStatus] = useState<ComplaintStatus>('Under Review');
  const [adminNote, setAdminNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [savingComplaint, setSavingComplaint] = useState(false);

  // User management
  const [roleFilter, setRoleFilter] = useState('');
  const [showNewUserModal, setShowNewUserModal] = useState(false);
  const [newUserRole, setNewUserRole] = useState<UserRole>('faculty');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserDept, setNewUserDept] = useState(DEPARTMENTS[0]);
  const [newUserUsn, setNewUserUsn] = useState('');
  const [newUserSem, setNewUserSem] = useState<number>(1);
  const [creatingUser, setCreatingUser] = useState(false);

  // Category creation
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cmpList, userList, catList, reportsData] = await Promise.all([
        fetchAdminComplaints(token, {
          department: deptFilter || undefined,
          semester: semFilter || undefined,
          categoryId: catFilter || undefined,
          status: statusFilter || undefined,
          search: searchTerm.trim() || undefined,
        }),
        fetchAdminUsers(token),
        fetchAdminCategories(token),
        fetchDepartmentReports(token),
      ]);
      setComplaints(cmpList);
      setUsers(userList);
      setCategories(catList);
      setDeptReports(reportsData.departmentRows);
      setCatReports(reportsData.categoryRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [token, deptFilter, semFilter, catFilter, statusFilter, searchTerm]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const facultyList = users.filter((u) => u.role === 'faculty' && u.is_active === 1);

  function openComplaintModal(c: AdminComplaint) {
    setSelectedComplaint(c);
    setAssignDept(c.assigned_department || c.department);
    setAssignFacultyId(c.assigned_faculty_id ? String(c.assigned_faculty_id) : '');
    setNextStatus(c.status);
    setAdminNote('');
    setRejectionReason(c.rejection_reason || '');
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedComplaint) return;
    setSavingComplaint(true);
    setError(null);
    try {
      await assignAdminComplaint(token, selectedComplaint.complaint_code, {
        assignedDepartment: assignDept,
        assignedFacultyId: assignFacultyId ? Number(assignFacultyId) : null,
      });
      setBannerMsg(
        `Complaint ${selectedComplaint.complaint_code} assigned to ${assignDept}.`
      );
      setSelectedComplaint(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setSavingComplaint(false);
    }
  }

  async function handleAdminStatusSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedComplaint) return;
    setSavingComplaint(true);
    setError(null);
    try {
      await updateAdminComplaintStatus(token, selectedComplaint.complaint_code, {
        status: nextStatus,
        note: adminNote,
        rejectionReason: nextStatus === 'Rejected' ? rejectionReason : undefined,
      });
      setBannerMsg(
        `Complaint ${selectedComplaint.complaint_code} updated to ${nextStatus}.`
      );
      setSelectedComplaint(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setSavingComplaint(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    setError(null);
    try {
      const created = await createAdminUser(token, {
        role: newUserRole,
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        department: newUserDept,
        usn: newUserRole === 'student' ? newUserUsn : undefined,
        semester: newUserRole === 'student' ? newUserSem : undefined,
      });
      setShowNewUserModal(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserUsn('');
      setBannerMsg(
        `${created.role.toUpperCase()} account created for ${created.name} (${created.email}).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account.');
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleToggleUserActive(target: AuthUser) {
    setError(null);
    try {
      await updateAdminUser(token, target.id, {
        is_active: target.is_active !== 1,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account.');
    }
  }

  async function handleChangeUserRole(target: AuthUser, role: UserRole) {
    setError(null);
    try {
      await updateAdminUser(token, target.id, { role });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change user role.');
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setCreatingCat(true);
    setError(null);
    try {
      const created = await createAdminCategory(token, {
        name: newCatName,
        description: newCatDesc,
      });
      setNewCatName('');
      setNewCatDesc('');
      setBannerMsg(`Category "${created.name}" added.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add category.');
    } finally {
      setCreatingCat(false);
    }
  }

  async function handleToggleCategory(cat: Category) {
    setError(null);
    try {
      await updateAdminCategory(token, cat.id, {
        is_active: cat.is_active !== 1,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update category.');
    }
  }

  async function handleExportCsv() {
    setError(null);
    try {
      await downloadAdminReportCsv(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV.');
    }
  }

  const filteredUsers = roleFilter
    ? users.filter((u) => u.role === roleFilter)
    : users;

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof ClipboardList }> = [
    { id: 'complaints', label: 'All Complaints', icon: ClipboardList },
    { id: 'users', label: 'User Accounts', icon: Users },
    { id: 'reports', label: 'Department Reports', icon: BarChart3 },
    { id: 'categories', label: 'Categories', icon: FolderKanban },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200">
          <img
            src={COLLEGE_CREST_URL}
            alt="Dr. Thimmaiah Institute of Technology"
            className="h-9 w-9 rounded-md object-contain bg-[#063970] border border-slate-200 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-[#0F2942] truncate">
              Dr. Thimmaiah IT
            </p>
            <p className="text-xs text-slate-500 truncate">Admin Governance</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-slate-500 truncate">{user.email}</p>
            <p className="text-slate-500 truncate mt-0.5">Administrator</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-72 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-sm font-bold text-[#0F2942]">
                Admin Console
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-500"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-3 rounded-lg text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-600 truncate">
              <Building2 className="h-4 w-4 text-blue-700 shrink-0 hidden sm:block" />
              <span className="font-medium text-slate-900 truncate">
                {navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('users');
                setShowNewUserModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Faculty / User</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {bannerMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-4">
              <span>{bannerMsg}</span>
              <button
                type="button"
                onClick={() => setBannerMsg(null)}
                className="text-xs font-medium text-emerald-800 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: ALL COMPLAINTS (AUTHORIZED IDENTITY + ROUTING) */}
          {activeTab === 'complaints' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="lg:col-span-2 relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search ID, subject, student name, or USN"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All Departments</option>
                  {STUDENT_DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={semFilter}
                  onChange={(e) => setSemFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All Semesters</option>
                  {SEMESTERS.map((s) => (
                    <option key={s} value={String(s)}>
                      Sem {s}
                    </option>
                  ))}
                </select>
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All Statuses</option>
                  {COMPLAINT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                {loading ? (
                  <div className="p-8 space-y-3">
                    <div className="h-8 bg-slate-100 rounded animate-pulse" />
                    <div className="h-8 bg-slate-100 rounded animate-pulse" />
                  </div>
                ) : complaints.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    No complaints recorded matching these filters.
                  </div>
                ) : (
                  <>
                    <div className="hidden lg:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                            <th className="py-3 px-4">Complaint ID</th>
                            <th className="py-3 px-4">Student Identity (Admin)</th>
                            <th className="py-3 px-4">Subject &amp; Category</th>
                            <th className="py-3 px-4">Routed To</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Manage</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {complaints.map((c) => (
                            <tr key={c.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-mono text-xs font-medium text-blue-800 whitespace-nowrap">
                                {c.complaint_code}
                              </td>
                              <td className="py-3 px-4">
                                <p className="text-xs font-semibold text-slate-900">
                                  {c.student_name}
                                </p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  {c.student_usn} · Sem {c.semester}
                                </p>
                              </td>
                              <td className="py-3 px-4 max-w-xs">
                                <p className="font-medium text-slate-900 truncate">
                                  {c.subject}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {c.category_name} · {c.department}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-700">
                                <p>{c.assigned_department || c.department}</p>
                                {c.assigned_faculty_name && (
                                  <p className="text-slate-500">
                                    {c.assigned_faculty_name}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <StatusTag status={c.status} />
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => openComplaintModal(c)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-blue-800 hover:bg-blue-50 cursor-pointer whitespace-nowrap"
                                >
                                  Assign / Manage
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="lg:hidden divide-y divide-slate-200">
                      {complaints.map((c) => (
                        <div key={c.id} className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-medium text-blue-800">
                              {c.complaint_code}
                            </span>
                            <StatusTag status={c.status} />
                          </div>
                          <p className="text-sm font-medium text-slate-900">{c.subject}</p>
                          <p className="text-xs text-slate-600">
                            Student: {c.student_name} ({c.student_usn}) · {c.department}
                          </p>
                          <button
                            type="button"
                            onClick={() => openComplaintModal(c)}
                            className="w-full py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-blue-800"
                          >
                            Assign / Manage
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: USER ACCOUNTS MANAGEMENT */}
          {activeTab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
                  {(['', 'student', 'faculty', 'admin'] as const).map((r) => (
                    <button
                      key={r || 'all'}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                        roleFilter === r
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {r || 'All Roles'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowNewUserModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Provision New Account
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4">Name &amp; Email</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Department</th>
                        <th className="py-3 px-4">USN / Sem</th>
                        <th className="py-3 px-4">Account Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{u.name}</p>
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={u.role}
                              disabled={u.id === user.id}
                              onChange={(e) =>
                                handleChangeUserRole(u, e.target.value as UserRole)
                              }
                              aria-label={`Role for ${u.name}`}
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium capitalize disabled:bg-slate-100"
                            >
                              <option value="student">student</option>
                              <option value="faculty">faculty</option>
                              <option value="admin">admin</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {u.department}
                          </td>
                          <td className="py-3 px-4 text-xs font-mono text-slate-500">
                            {u.usn ? `${u.usn} (Sem ${u.semester})` : '—'}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium">
                            {u.is_active === 1 ? (
                              <span className="text-emerald-700">Active</span>
                            ) : (
                              <span className="text-red-700">Deactivated</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              disabled={u.id === user.id}
                              onClick={() => handleToggleUserActive(u)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              {u.is_active === 1 ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DEPARTMENT-WISE REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Department-Wise Complaint Analytics
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live aggregation across all departments and grievance categories.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap self-start"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV Report
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Department Resolution Summary
                  </h3>
                </div>
                {deptReports.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No complaints submitted yet to generate department reports.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                          <th className="py-3 px-4">Department</th>
                          <th className="py-3 px-4 text-right">Total</th>
                          <th className="py-3 px-4 text-right">Submitted</th>
                          <th className="py-3 px-4 text-right">Under Review</th>
                          <th className="py-3 px-4 text-right">In Progress</th>
                          <th className="py-3 px-4 text-right">Resolved</th>
                          <th className="py-3 px-4 text-right">Rejected</th>
                          <th className="py-3 px-4 text-right">Resolution Rate</th>
                          <th className="py-3 px-4 text-right">Avg Rating</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {deptReports.map((row) => (
                          <tr key={row.department}>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {row.department}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                              {row.total}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                              {row.submitted}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                              {row.under_review}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-700">
                              {row.in_progress}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                              {row.resolved}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                              {row.rejected}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {row.resolution_rate}%
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                              {row.avg_rating !== null ? `${row.avg_rating}/5` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Category Distribution
                  </h3>
                </div>
                {catReports.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No category data recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                          <th className="py-3 px-4">Category</th>
                          <th className="py-3 px-4 text-right">Total</th>
                          <th className="py-3 px-4 text-right">Pending</th>
                          <th className="py-3 px-4 text-right">Resolved</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {catReports.map((row) => (
                          <tr key={row.category_name}>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {row.category_name}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {row.total}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                              {row.pending}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                              {row.resolved}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: CATEGORY MANAGEMENT */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Complaint Categories
                  </h2>
                </div>
                <div className="divide-y divide-slate-200">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {cat.name}
                          </p>
                          <span className="font-mono text-xs text-slate-400 tabular-nums">
                            {cat.complaint_count ?? 0} cases
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{cat.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleCategory(cat)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer shrink-0 ${
                          cat.is_active === 1
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {cat.is_active === 1 ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Add Category
                </h3>
                <form onSubmit={handleCreateCategory} className="space-y-4">
                  <div>
                    <label
                      htmlFor="new-cat-name"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Category Name
                    </label>
                    <input
                      id="new-cat-name"
                      type="text"
                      required
                      minLength={3}
                      maxLength={80}
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="e.g., Library & Digital Resources"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-cat-desc"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Description
                    </label>
                    <textarea
                      id="new-cat-desc"
                      rows={3}
                      maxLength={300}
                      value={newCatDesc}
                      onChange={(e) => setNewCatDesc(e.target.value)}
                      placeholder="Scope of issues covered under this category"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={creatingCat}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    {creatingCat ? 'Adding...' : 'Add Category'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Admin Complaint Assignment & Resolution Modal */}
      {selectedComplaint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Admin complaint management"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-800">
                  {selectedComplaint.complaint_code}
                </p>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {selectedComplaint.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComplaint(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Authorized Student Identity Record */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-1">
                <p className="font-semibold text-slate-900">
                  Authorized Student Record (Hidden from Faculty)
                </p>
                <p className="text-slate-700">
                  Name: <span className="font-medium">{selectedComplaint.student_name}</span>{' '}
                  · USN:{' '}
                  <span className="font-mono font-medium">
                    {selectedComplaint.student_usn}
                  </span>{' '}
                  · Email: <span className="font-medium">{selectedComplaint.student_email}</span>
                </p>
                <p className="text-slate-500">
                  {selectedComplaint.department} · Semester {selectedComplaint.semester} ·{' '}
                  {formatDateTime(selectedComplaint.created_at)}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  Description
                </h4>
                <p className="text-sm text-slate-800 whitespace-pre-wrap bg-white border border-slate-200 rounded-lg p-4">
                  {selectedComplaint.description}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Attachments
                </h4>
                <AttachmentList
                  token={token}
                  attachments={selectedComplaint.attachments}
                />
              </div>

              {selectedComplaint.feedback_rating !== null && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                      Student Resolution Feedback
                    </h4>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`h-4 w-4 ${
                            star <= (selectedComplaint.feedback_rating ?? 0)
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-slate-300'
                          }`}
                        />
                      ))}
                      <span className="ml-1 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                        {selectedComplaint.feedback_rating}/5
                      </span>
                    </div>
                  </div>
                  {selectedComplaint.feedback_comment && (
                    <p className="text-sm text-slate-700 bg-white border border-slate-200 rounded-lg p-3">
                      {selectedComplaint.feedback_comment}
                    </p>
                  )}
                </div>
              )}

              {/* Assign to Faculty / Department */}
              <form
                onSubmit={handleAssignSubmit}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <h4 className="text-sm font-semibold text-slate-900">
                  Assign to Department or Faculty
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Target Department
                    </label>
                    <select
                      value={assignDept}
                      onChange={(e) => setAssignDept(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Assigned Faculty Member (Optional)
                    </label>
                    <select
                      value={assignFacultyId}
                      onChange={(e) => setAssignFacultyId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Department Queue (Unassigned)</option>
                      {facultyList.map((f) => (
                        <option key={f.id} value={String(f.id)}>
                          {f.name} ({f.department})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingComplaint}
                    className="px-4 py-2 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
                  >
                    Save Assignment
                  </button>
                </div>
              </form>

              {/* Admin Status Override */}
              <form
                onSubmit={handleAdminStatusSubmit}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <h4 className="text-sm font-semibold text-slate-900">
                  Administrative Status Update
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as ComplaintStatus)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {COMPLAINT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  {nextStatus === 'Rejected' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Rejection Reason
                      </label>
                      <input
                        type="text"
                        required
                        minLength={5}
                        maxLength={500}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Reason for rejection"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Official Note
                  </label>
                  <textarea
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={2}
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="Enter administrative resolution or escalation note..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingComplaint}
                    className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
                  >
                    Update Status &amp; Notify Student
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Provision New User Modal */}
      {showNewUserModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Provision new account"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-display text-base font-bold text-slate-900">
                Provision User Account
              </h3>
              <button
                type="button"
                onClick={() => setShowNewUserModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Account Role
                </label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="faculty">Faculty Member</option>
                  <option value="student">Student</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Prof. Ramesh Kulkarni"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Official College Email
                </label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="ramesh.cse@drtit.edu.in"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <select
                  value={newUserDept}
                  onChange={(e) => setNewUserDept(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {(newUserRole === 'student' ? STUDENT_DEPARTMENTS : DEPARTMENTS).map(
                    (d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    )
                  )}
                </select>
              </div>
              {newUserRole === 'student' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      USN
                    </label>
                    <input
                      type="text"
                      required
                      minLength={4}
                      maxLength={20}
                      value={newUserUsn}
                      onChange={(e) => setNewUserUsn(e.target.value.toUpperCase())}
                      placeholder="1MIT23CS099"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Semester
                    </label>
                    <select
                      value={newUserSem}
                      onChange={(e) => setNewUserSem(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {SEMESTERS.map((s) => (
                        <option key={s} value={s}>
                          Sem {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Initial Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Create password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewUserModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {creatingUser ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
