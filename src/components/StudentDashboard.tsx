import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  CheckCheck,
  FilePlus2,
  History,
  LayoutList,
  LogOut,
  Menu,
  Paperclip,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  fetchStudentComplaints,
  fetchStudentNotifications,
  getPublicCategories,
  markAllNotificationsRead,
  markNotificationRead,
  submitComplaintFeedback,
  submitStudentComplaint,
} from '../api';
import { COMPLAINT_STATUSES } from '../types';
import type {
  AnonymousComplaint,
  AuthUser,
  Category,
  NotificationItem,
} from '../types';
import { AttachmentList } from './AttachmentViewer';
import { formatDateTime, StatusTag } from './StatusTag';

type StudentTab = 'complaints' | 'submit' | 'history' | 'notifications';

interface StudentDashboardProps {
  token: string;
  user: AuthUser;
  onLogout: () => void;
}

const COLLEGE_CREST_URL = '/assets/aistudio/image_1977d16e.png';

export function StudentDashboard({
  token,
  user,
  onLogout,
}: StudentDashboardProps) {
  const [activeTab, setActiveTab] = useState<StudentTab>('complaints');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [complaints, setComplaints] = useState<AnonymousComplaint[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedComplaint, setSelectedComplaint] =
    useState<AnonymousComplaint | null>(null);

  // Submit form state
  const [categoryId, setCategoryId] = useState<number>(0);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Feedback & rating state for resolved complaints
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cmpList, catList, notifData] = await Promise.all([
        fetchStudentComplaints(token, {
          search: searchTerm.trim() || undefined,
          status: statusFilter || undefined,
        }),
        getPublicCategories(),
        fetchStudentNotifications(token),
      ]);
      setComplaints(cmpList);
      setCategories(catList);
      setCategoryId((prev) => (prev === 0 && catList[0] ? catList[0].id : prev));
      setNotifications(notifData.notifications);
      setUnreadCount(notifData.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [token, searchTerm, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files || []);
    const combined = [...files, ...picked].slice(0, 3);
    setFiles(combined);
    e.target.value = '';
  }

  function removeFile(idx: number) {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSubmitting(true);
    try {
      const created = await submitStudentComplaint(token, {
        categoryId,
        subject,
        description,
        files,
      });
      setSubject('');
      setDescription('');
      setFiles([]);
      setSubmitSuccess(
        `Complaint ${created.complaint_code} submitted securely. Use this ID to track updates.`
      );
      await loadData();
      setSelectedComplaint(created);
      setActiveTab('complaints');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMarkRead(id: number) {
    try {
      await markNotificationRead(token, id);
      await loadData();
    } catch {
      // ignore
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead(token);
      await loadData();
    } catch {
      // ignore
    }
  }

  function openComplaintDetail(c: AnonymousComplaint) {
    setSelectedComplaint(c);
    setRatingValue(5);
    setFeedbackComment('');
    setFeedbackError(null);
  }

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedComplaint) return;
    setFeedbackError(null);
    setSubmittingFeedback(true);
    try {
      const updated = await submitComplaintFeedback(
        token,
        selectedComplaint.complaint_code,
        {
          rating: ratingValue,
          comment: feedbackComment,
        }
      );
      setSelectedComplaint(updated);
      setFeedbackComment('');
      await loadData();
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Unable to submit feedback.'
      );
    } finally {
      setSubmittingFeedback(false);
    }
  }

  function openComplaintFromNotification(notif: NotificationItem) {
    if (!notif.is_read) {
      handleMarkRead(notif.id);
    }
    if (notif.complaint_code) {
      const found = complaints.find((c) => c.complaint_code === notif.complaint_code);
      if (found) {
        openComplaintDetail(found);
        setActiveTab('complaints');
      }
    }
  }

  const totalCount = complaints.length;
  const openCount = complaints.filter((c) =>
    ['Submitted', 'Under Review', 'In Progress'].includes(c.status)
  ).length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;

  const navItems: Array<{
    id: StudentTab;
    label: string;
    icon: typeof LayoutList;
    badge?: number;
  }> = [
    { id: 'complaints', label: 'My Complaints', icon: LayoutList },
    { id: 'submit', label: 'Submit Complaint', icon: FilePlus2 },
    { id: 'history', label: 'Complaint History', icon: History },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
  ];

  const historyEvents = complaints
    .flatMap((c) =>
      c.updates.map((u) => ({
        complaintCode: c.complaint_code,
        subject: c.subject,
        categoryName: c.category_name,
        ...u,
      }))
    )
    .sort((a, b) => b.id - a.id);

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
            <p className="text-xs text-slate-500 truncate">Student Portal</p>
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
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="font-mono text-slate-500 truncate">{user.usn}</p>
            <p className="text-slate-500 truncate mt-0.5">
              {user.department} · Sem {user.semester}
            </p>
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
                Student Portal
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation"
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
                    className={`w-full flex items-center justify-between px-3 py-3 rounded-lg text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-900">{user.name}</p>
              <p className="text-xs font-mono text-slate-500">{user.usn}</p>
              <button
                type="button"
                onClick={onLogout}
                className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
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

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Alerts</span>
              {unreadCount > 0 && (
                <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                  ({unreadCount})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('submit')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New Complaint</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {submitSuccess && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-4">
              <span>{submitSuccess}</span>
              <button
                type="button"
                onClick={() => setSubmitSuccess(null)}
                className="text-emerald-700 hover:text-emerald-950 text-xs font-medium cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: MY COMPLAINTS & STATUS TRACKING */}
          {activeTab === 'complaints' && (
            <div className="space-y-6">
              {/* Summary Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Total Submitted</p>
                  <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {totalCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Active / In Review</p>
                  <p className="mt-1 font-display text-2xl font-bold text-blue-700 tabular-nums">
                    {openCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Resolved</p>
                  <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
                    {resolvedCount}
                  </p>
                </div>
              </div>

              {/* Search & Status Filter */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Track by Complaint ID (e.g., CMP-2026-...) or subject"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">All Statuses</option>
                  {COMPLAINT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Complaints Table / List */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                {loading ? (
                  <div className="p-8 space-y-3">
                    <div className="h-8 bg-slate-100 rounded animate-pulse" />
                    <div className="h-8 bg-slate-100 rounded animate-pulse" />
                    <div className="h-8 bg-slate-100 rounded animate-pulse" />
                  </div>
                ) : complaints.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-900">
                      No complaints match your filter.
                    </p>
                    <p className="text-xs text-slate-500">
                      Submit a new grievance anonymously to receive a tracking ID.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('submit')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Submit First Complaint
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                            <th className="py-3 px-4">Complaint ID</th>
                            <th className="py-3 px-4">Subject &amp; Category</th>
                            <th className="py-3 px-4">Submitted</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {complaints.map((c) => (
                            <tr
                              key={c.id}
                              className="hover:bg-slate-50 transition-colors"
                            >
                              <td className="py-3 px-4 font-mono text-xs font-medium text-blue-800 whitespace-nowrap">
                                {c.complaint_code}
                              </td>
                              <td className="py-3 px-4 max-w-md">
                                <p className="font-medium text-slate-900 truncate">
                                  {c.subject}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {c.category_name} · {c.department} · Sem {c.semester}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                                {formatDateTime(c.created_at)}
                              </td>
                              <td className="py-3 px-4">
                                <StatusTag status={c.status} />
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  {c.status === 'Resolved' && c.feedback_rating === null && (
                                    <button
                                      type="button"
                                      onClick={() => openComplaintDetail(c)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-medium text-amber-800 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                                    >
                                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                                      Rate Resolution
                                    </button>
                                  )}
                                  {c.feedback_rating !== null && (
                                    <span className="inline-flex items-center gap-1 text-xs font-mono text-amber-700 tabular-nums whitespace-nowrap">
                                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                                      {c.feedback_rating}/5
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openComplaintDetail(c)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                                  >
                                    Track Status
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Cards */}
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
                            {c.category_name} · {formatDateTime(c.created_at)}
                            {c.feedback_rating !== null && ` · Rated ${c.feedback_rating}/5`}
                          </p>
                          <button
                            type="button"
                            onClick={() => openComplaintDetail(c)}
                            className="w-full py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
                          >
                            {c.status === 'Resolved' && c.feedback_rating === null
                              ? 'View Status & Rate Resolution'
                              : 'View Status & Timeline'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: SUBMIT NEW COMPLAINT */}
          {activeTab === 'submit' && (
            <div className="max-w-3xl">
              <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Submit Anonymous Grievance
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Your department and semester are attached automatically. Your name, USN, and
                    email are hidden from faculty reviewers.
                  </p>
                </div>

                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-3 text-xs text-blue-950">
                  <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Privacy Guarantee Active</p>
                    <p className="mt-0.5 text-blue-900/80">
                      Faculty will only view the generated Complaint ID, category, subject,
                      description, <span className="font-medium">{user.department}</span>, and{' '}
                      <span className="font-medium">Semester {user.semester}</span>.
                    </p>
                  </div>
                </div>

                {submitError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    {submitError}
                  </div>
                )}

                <form onSubmit={handleSubmitComplaint} className="space-y-5">
                  {/* Auto-populated profile metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1.5">
                        Department (from profile)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={user.department}
                        className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700 cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1.5">
                        Semester (from profile)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`Semester ${user.semester}`}
                        className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700 cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-category"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Complaint Category
                    </label>
                    <select
                      id="cmp-category"
                      required
                      value={categoryId}
                      onChange={(e) => setCategoryId(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-subject"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Complaint Subject
                    </label>
                    <input
                      id="cmp-subject"
                      type="text"
                      required
                      minLength={5}
                      maxLength={160}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief, clear summary of the issue"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-desc"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Detailed Complaint Description
                    </label>
                    <textarea
                      id="cmp-desc"
                      required
                      minLength={15}
                      maxLength={4000}
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the location, date/time, and specific details. Avoid including your own name or USN in the text if you wish to stay anonymous to faculty."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Optional Supporting Attachment or Image (Max 3 files, 5MB each)
                    </label>
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
                        <Paperclip className="h-3.5 w-3.5" />
                        <span>Choose Files (JPG, PNG, WebP, PDF, TXT)</span>
                        <input
                          type="file"
                          multiple
                          accept=".jpg,.jpeg,.png,.webp,.pdf,.txt"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                      <p className="mt-2 text-xs text-slate-500">
                        Uploaded filenames are automatically stripped and renamed on the server so
                        faculty never see your local file names.
                      </p>

                      {files.length > 0 && (
                        <ul className="mt-3 space-y-2">
                          {files.map((file, idx) => (
                            <li
                              key={`${file.name}-${idx}`}
                              className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                            >
                              <span className="truncate text-slate-700">
                                {file.name} ({Math.round(file.size / 1024)} KB)
                              </span>
                              <button
                                type="button"
                                onClick={() => removeFile(idx)}
                                className="text-red-600 hover:text-red-800 ml-3 cursor-pointer"
                                aria-label="Remove file"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('complaints')}
                      className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Submitting Complaint...' : 'Submit Complaint'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: COMPLAINT HISTORY */}
          {activeTab === 'history' && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Complaint Status History
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chronological log of every submission and review action across your complaints.
                </p>
              </div>
              {historyEvents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No complaint activity recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {historyEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-blue-800">
                            {ev.complaintCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ev.categoryName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatDateTime(ev.created_at)}</span>
                        </div>
                        <p className="text-sm font-medium text-slate-900">{ev.subject}</p>
                        <p className="text-xs text-slate-600">{ev.note}</p>
                      </div>
                      <div className="shrink-0">
                        <StatusTag status={ev.new_status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Status Notifications
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Alerts triggered whenever faculty or administration updates your complaint.
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark All Read
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  You have no notifications yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        n.is_read ? 'bg-white' : 'bg-blue-50/40'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-900 text-sm">
                            {n.title}
                          </span>
                          {!n.is_read && (
                            <span className="font-mono text-xs font-semibold text-blue-700">
                              Unread
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600">{n.message}</p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {formatDateTime(n.created_at)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {n.complaint_code && (
                          <button
                            type="button"
                            onClick={() => openComplaintFromNotification(n)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                          >
                            View Complaint
                          </button>
                        )}
                        {!n.is_read && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n.id)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Mark Read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Complaint Detail & Status Tracking Modal */}
      {selectedComplaint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Complaint status details"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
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
                </div>
                <StatusTag status={selectedComplaint.status} />
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                  Description
                </h4>
                <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4">
                  {selectedComplaint.description}
                </p>
              </div>

              {selectedComplaint.status === 'Rejected' &&
                selectedComplaint.rejection_reason && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                    <p className="text-xs font-semibold text-red-900">Rejection Reason</p>
                    <p className="mt-1 text-sm text-red-800">
                      {selectedComplaint.rejection_reason}
                    </p>
                  </div>
                )}

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Attachments
                </h4>
                <AttachmentList
                  token={token}
                  attachments={selectedComplaint.attachments}
                />
              </div>

              {/* Rating & Feedback Section (Only when Resolved) */}
              {selectedComplaint.status === 'Resolved' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                  {selectedComplaint.feedback_rating !== null ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">
                          Your Resolution Feedback
                        </h4>
                        <div className="flex items-center gap-1" aria-label={`Rated ${selectedComplaint.feedback_rating} out of 5 stars`}>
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
                          <span className="ml-1.5 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                            {selectedComplaint.feedback_rating}/5
                          </span>
                        </div>
                      </div>
                      {selectedComplaint.feedback_comment && (
                        <p className="text-sm text-slate-700 bg-white border border-slate-200 rounded-lg p-3">
                          {selectedComplaint.feedback_comment}
                        </p>
                      )}
                      {selectedComplaint.feedback_submitted_at && (
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          Submitted {formatDateTime(selectedComplaint.feedback_submitted_at)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitFeedback} className="space-y-3">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Rate Resolution &amp; Provide Feedback
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Let the college know how satisfied you are with how this issue was resolved.
                        </p>
                      </div>

                      {feedbackError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                          {feedbackError}
                        </div>
                      )}

                      <div>
                        <p className="text-xs font-medium text-slate-700 mb-1.5">
                          Satisfaction Rating
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { val: 1, label: 'Poor' },
                            { val: 2, label: 'Fair' },
                            { val: 3, label: 'Good' },
                            { val: 4, label: 'Very Good' },
                            { val: 5, label: 'Excellent' },
                          ].map((item) => {
                            const active = item.val <= ratingValue;
                            return (
                              <button
                                key={item.val}
                                type="button"
                                onClick={() => setRatingValue(item.val)}
                                aria-label={`Rate ${item.val} out of 5 (${item.label})`}
                                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                  ratingValue === item.val
                                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <Star
                                  className={`h-4 w-4 ${
                                    active
                                      ? 'fill-amber-500 text-amber-500'
                                      : 'text-slate-300'
                                  }`}
                                />
                                <span className="tabular-nums">{item.val}</span>
                              </button>
                            );
                          })}
                          <span className="ml-2 text-xs text-slate-600">
                            {
                              ['Poor', 'Fair', 'Good', 'Very Good', 'Excellent'][
                                ratingValue - 1
                              ]
                            }
                          </span>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="student-feedback-comment"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Feedback Comment (Optional)
                        </label>
                        <textarea
                          id="student-feedback-comment"
                          rows={3}
                          maxLength={1000}
                          value={feedbackComment}
                          onChange={(e) => setFeedbackComment(e.target.value)}
                          placeholder="Share any remarks about the resolution speed or outcome..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={submittingFeedback}
                          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          {submittingFeedback ? 'Submitting Feedback...' : 'Submit Feedback'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                  Status Timeline
                </h4>
                <div className="space-y-3">
                  {selectedComplaint.updates.map((upd) => (
                    <div
                      key={upd.id}
                      className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          {upd.actor_label}
                        </span>
                        <StatusTag status={upd.new_status} />
                      </div>
                      <p className="text-xs text-slate-600">{upd.note}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(upd.created_at)}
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
