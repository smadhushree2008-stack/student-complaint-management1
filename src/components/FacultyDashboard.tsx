import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  FilterX,
  LogOut,
  Menu,
  Search,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import {
  fetchFacultyComplaints,
  fetchFacultyStats,
  getPublicCategories,
  updateFacultyComplaintStatus,
} from '../api';
import {
  COMPLAINT_STATUSES,
  SEMESTERS,
  STUDENT_DEPARTMENTS,
} from '../types';
import type {
  AnonymousComplaint,
  AuthUser,
  Category,
  ComplaintStatus,
  FacultyStats,
} from '../types';
import { AttachmentList } from './AttachmentViewer';
import { formatDateTime, StatusTag } from './StatusTag';

interface FacultyDashboardProps {
  token: string;
  user: AuthUser;
  onLogout: () => void;
}

const COLLEGE_CREST_URL = '/assets/aistudio/image_1977d16e.png';

export function FacultyDashboard({
  token,
  user,
  onLogout,
}: FacultyDashboardProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [stats, setStats] = useState<FacultyStats>({
    total: 0,
    new_count: 0,
    pending_count: 0,
    resolved_count: 0,
    rejected_count: 0,
  });
  const [complaints, setComplaints] = useState<AnonymousComplaint[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Selected complaint for review & status update
  const [selectedComplaint, setSelectedComplaint] =
    useState<AnonymousComplaint | null>(null);
  const [targetStatus, setTargetStatus] = useState<ComplaintStatus>('In Progress');
  const [resolutionNote, setResolutionNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, listData, catList] = await Promise.all([
        fetchFacultyStats(token),
        fetchFacultyComplaints(token, {
          department: departmentFilter || undefined,
          semester: semesterFilter || undefined,
          categoryId: categoryFilter || undefined,
          status: statusFilter || undefined,
          search: searchTerm.trim() || undefined,
        }),
        getPublicCategories(),
      ]);
      setStats(statsData);
      setComplaints(listData);
      setCategories(catList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load complaints.');
    } finally {
      setLoading(false);
    }
  }, [
    token,
    departmentFilter,
    semesterFilter,
    categoryFilter,
    statusFilter,
    searchTerm,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function clearFilters() {
    setSearchTerm('');
    setDepartmentFilter('');
    setSemesterFilter('');
    setCategoryFilter('');
    setStatusFilter('');
  }

  function openComplaintModal(c: AnonymousComplaint) {
    setSelectedComplaint(c);
    setTargetStatus(c.status === 'Submitted' ? 'Under Review' : c.status);
    setResolutionNote('');
    setRejectionReason(c.rejection_reason || '');
    setUpdateError(null);
  }

  async function handleStatusUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedComplaint) return;
    setUpdateError(null);
    setUpdateSuccess(null);
    setUpdating(true);
    try {
      const updated = await updateFacultyComplaintStatus(
        token,
        selectedComplaint.complaint_code,
        {
          status: targetStatus,
          note: resolutionNote,
          rejectionReason:
            targetStatus === 'Rejected' ? rejectionReason : undefined,
        }
      );
      setSelectedComplaint(updated);
      setResolutionNote('');
      setUpdateSuccess(
        `Complaint ${updated.complaint_code} updated to ${updated.status}. Student notified.`
      );
      await loadData();
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setUpdating(false);
    }
  }

  const hasActiveFilters = Boolean(
    searchTerm ||
      departmentFilter ||
      semesterFilter ||
      categoryFilter ||
      statusFilter
  );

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
            <p className="text-xs text-slate-500 truncate">Faculty Review Portal</p>
          </div>
        </div>

        <div className="flex-1 p-4 space-y-4">
          <div className="space-y-1">
            <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Quick Queues
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium cursor-pointer ${
                !statusFilter
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>All Complaints</span>
              <span className="font-mono text-xs tabular-nums">{stats.total}</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Submitted')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium cursor-pointer ${
                statusFilter === 'Submitted'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>New Submissions</span>
              <span className="font-mono text-xs tabular-nums">{stats.new_count}</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('In Progress')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium cursor-pointer ${
                statusFilter === 'In Progress'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>In Progress</span>
              <span className="font-mono text-xs tabular-nums">
                {stats.pending_count}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Resolved')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium cursor-pointer ${
                statusFilter === 'Resolved'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>Resolved</span>
              <span className="font-mono text-xs tabular-nums">
                {stats.resolved_count}
              </span>
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed">
            <p className="font-semibold text-slate-800 flex items-center gap-1.5 mb-1">
              <ShieldAlert className="h-3.5 w-3.5 text-blue-700" />
              Anonymity Enforced
            </p>
            Student identity fields (name, USN, email) are excluded by the server API.
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-slate-500 truncate">{user.email}</p>
            <p className="text-slate-500 truncate mt-0.5">{user.department}</p>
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
                Faculty Portal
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
            <div className="flex-1 p-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  clearFilters();
                  setMobileNavOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium bg-blue-50 text-blue-800"
              >
                All Anonymous Complaints ({stats.total})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('Submitted');
                  setMobileNavOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                New Complaints ({stats.new_count})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('Resolved');
                  setMobileNavOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Resolved ({stats.resolved_count})
              </button>
            </div>
            <div className="p-4 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.department}</p>
              <button
                type="button"
                onClick={onLogout}
                className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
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
                Faculty Complaint Management
              </span>
            </div>
          </div>

          <div className="text-xs text-slate-500 hidden sm:block whitespace-nowrap">
            {user.department}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {updateSuccess && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-4">
              <span>{updateSuccess}</span>
              <button
                type="button"
                onClick={() => setUpdateSuccess(null)}
                className="text-xs font-medium text-emerald-800 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Complaints</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {stats.total}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">New Complaints</p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-700 tabular-nums">
                {stats.new_count}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Pending Complaints</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
                {stats.pending_count}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Resolved Complaints</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
                {stats.resolved_count}
              </p>
            </div>
          </div>

          {/* Search & Filters Bar */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2 relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by Complaint ID or subject"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                aria-label="Filter by department"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Departments</option>
                {STUDENT_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                aria-label="Filter by semester"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Semesters</option>
                {SEMESTERS.map((sem) => (
                  <option key={sem} value={String(sem)}>
                    Semester {sem}
                  </option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Statuses</option>
                {COMPLAINT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-1">
                <p className="text-xs text-slate-500">
                  Showing {complaints.length} matching anonymous complaints
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  <FilterX className="h-3.5 w-3.5" />
                  Clear Filters
                </button>
              </div>
            )}
          </div>

          {/* Anonymous Complaints List */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {loading ? (
              <div className="p-8 space-y-3">
                <div className="h-8 bg-slate-100 rounded animate-pulse" />
                <div className="h-8 bg-slate-100 rounded animate-pulse" />
                <div className="h-8 bg-slate-100 rounded animate-pulse" />
              </div>
            ) : complaints.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900">
                  No complaints match the current filters.
                </p>
                <p className="text-xs text-slate-500">
                  Complaints submitted by students across departments appear here anonymously.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table (No Student Identity Columns) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4">Complaint ID</th>
                        <th className="py-3 px-4">Category &amp; Subject</th>
                        <th className="py-3 px-4">Department</th>
                        <th className="py-3 px-4">Semester</th>
                        <th className="py-3 px-4">Submitted At</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {complaints.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-mono text-xs font-medium text-blue-800 whitespace-nowrap">
                            {c.complaint_code}
                          </td>
                          <td className="py-3 px-4 max-w-sm">
                            <p className="font-medium text-slate-900 truncate">
                              {c.subject}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {c.category_name}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {c.department}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                            Sem {c.semester}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDateTime(c.created_at)}
                          </td>
                          <td className="py-3 px-4">
                            <StatusTag status={c.status} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openComplaintModal(c)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-blue-800 hover:bg-blue-50 hover:border-blue-200 cursor-pointer whitespace-nowrap"
                            >
                              Review &amp; Update
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile List */}
                <div className="md:hidden divide-y divide-slate-200">
                  {complaints.map((c) => (
                    <div key={c.id} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-blue-800">
                          {c.complaint_code}
                        </span>
                        <StatusTag status={c.status} />
                      </div>
                      <p className="text-sm font-medium text-slate-900">{c.subject}</p>
                      <p className="text-xs text-slate-500">
                        {c.category_name} · {c.department} · Sem {c.semester}
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {formatDateTime(c.created_at)}
                      </p>
                      <button
                        type="button"
                        onClick={() => openComplaintModal(c)}
                        className="w-full py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-blue-800"
                      >
                        Review &amp; Update Status
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Review & Status Update Modal */}
      {selectedComplaint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Faculty complaint review"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-800">
                  {selectedComplaint.complaint_code}
                </p>
                <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 space-x-2">
                  <span>{selectedComplaint.category_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedComplaint.department}</span>
                  <span aria-hidden="true">·</span>
                  <span>Semester {selectedComplaint.semester}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatDateTime(selectedComplaint.created_at)}
                  </span>
                </div>
                <StatusTag status={selectedComplaint.status} />
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  Complaint Description
                </h4>
                <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4">
                  {selectedComplaint.description}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Anonymized Attachments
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
                      Anonymous Student Feedback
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

              {/* Status Update Form */}
              <form
                onSubmit={handleStatusUpdate}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Update Resolution Status
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTargetStatus('In Progress')}
                      className="px-2.5 py-1 rounded-md border border-blue-200 bg-white text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                    >
                      Mark In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetStatus('Resolved')}
                      className="px-2.5 py-1 rounded-md border border-emerald-200 bg-white text-xs font-medium text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>

                {updateError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {updateError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="faculty-status-select"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    New Status
                  </label>
                  <select
                    id="faculty-status-select"
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value as ComplaintStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Under Review">Under Review</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                {targetStatus === 'Rejected' && (
                  <div>
                    <label
                      htmlFor="faculty-rejection-reason"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Rejection Reason (Required)
                    </label>
                    <input
                      id="faculty-rejection-reason"
                      type="text"
                      required
                      minLength={5}
                      maxLength={500}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Specify why this complaint cannot be processed"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="faculty-note"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Response / Resolution Note
                  </label>
                  <textarea
                    id="faculty-note"
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={3}
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="Add action taken, inspection schedule, or resolution details..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={updating}
                    className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {updating ? 'Saving Update...' : 'Save Status & Notify Student'}
                  </button>
                </div>
              </form>

              {/* Timeline */}
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Audit Timeline
                </h4>
                <div className="space-y-2.5">
                  {selectedComplaint.updates.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          {u.actor_label}
                        </span>
                        <StatusTag status={u.new_status} />
                      </div>
                      <p className="text-xs text-slate-600">{u.note}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(u.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
