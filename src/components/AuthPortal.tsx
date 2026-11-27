import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  getPublicCategories,
  getSetupStatus,
  loginUser,
  registerFaculty,
  registerStudent,
  setupInitialAdmin,
} from '../api';
import type { SetupStatus } from '../api';
import {
  DEPARTMENTS,
  SEMESTERS,
  STUDENT_DEPARTMENTS,
} from '../types';
import type { AuthUser, Category, UserRole } from '../types';

interface AuthPortalProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

const COLLEGE_CREST_URL = '/assets/aistudio/image_1977d16e.png';
const CAMPUS_BANNER_URL = '/src/assets/images/college_campus_banner_1795769572975.jpg';

export function AuthPortal({ onAuthenticated }: AuthPortalProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [studentMode, setStudentMode] = useState<'login' | 'register'>('login');
  const [facultyMode, setFacultyMode] = useState<'login' | 'register'>('login');
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [crestFailed, setCrestFailed] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Student registration state
  const [regName, setRegName] = useState('');
  const [regUsn, setRegUsn] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regDept, setRegDept] = useState(STUDENT_DEPARTMENTS[0]);
  const [regSemester, setRegSemester] = useState<number>(1);

  // Faculty registration state
  const [facName, setFacName] = useState('');
  const [facEmail, setFacEmail] = useState('');
  const [facDept, setFacDept] = useState(DEPARTMENTS[0]);
  const [facPassword, setFacPassword] = useState('');
  const [showFacPassword, setShowFacPassword] = useState(false);

  // First-run Admin bootstrap state
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSetupStatus()
      .then(setSetupStatus)
      .catch(() => {
        // Non-blocking
      });
    getPublicCategories()
      .then(setCategories)
      .catch(() => {
        // Non-blocking
      });
  }, []);

  function switchRole(role: UserRole) {
    setSelectedRole(role);
    setError(null);
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { token, user } = await loginUser({
        email: loginEmail,
        password: loginPassword,
        expectedRole: selectedRole,
      });
      onAuthenticated(token, user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStudentRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { token, user } = await registerStudent({
        name: regName,
        usn: regUsn,
        email: regEmail,
        password: regPassword,
        department: regDept,
        semester: regSemester,
      });
      onAuthenticated(token, user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFacultyRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { token, user } = await registerFaculty({
        name: facName,
        email: facEmail,
        password: facPassword,
        department: facDept,
      });
      onAuthenticated(token, user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faculty registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { token, user } = await setupInitialAdmin({
        name: adminName,
        email: adminEmail,
        password: adminPassword,
      });
      onAuthenticated(token, user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize administrator.');
    } finally {
      setSubmitting(false);
    }
  }

  const showAdminBootstrap =
    selectedRole === 'admin' &&
    setupStatus !== null &&
    !setupStatus.adminConfigured &&
    !setupStatus.envBootstrapActive;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-3 whitespace-nowrap shrink-0"
          >
            {!crestFailed ? (
              <img
                src={COLLEGE_CREST_URL}
                alt="Dr. Thimmaiah Institute of Technology crest"
                onError={() => setCrestFailed(true)}
                className="h-10 w-10 rounded-lg object-contain bg-[#063970] border border-slate-200 shrink-0"
              />
            ) : (
              <div className="h-9 w-9 rounded-lg bg-[#0F2942] text-white flex items-center justify-center">
                <Building2 className="h-5 w-5" />
              </div>
            )}
            <span className="font-display text-sm sm:text-lg font-bold tracking-tight text-[#0F2942] whitespace-nowrap shrink-0 truncate max-w-[210px] sm:max-w-none">
              Dr. Thimmaiah Institute of Technology
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#privacy-model"
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0"
            >
              Privacy Model
            </a>
            <a
              href="#categories"
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0"
            >
              Categories
            </a>
            <a
              href="#portals"
              onClick={() => switchRole('faculty')}
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0"
            >
              Faculty Access
            </a>
            <a
              href="#portals"
              onClick={() => switchRole('admin')}
              className="hover:text-[#0F2942] transition-colors whitespace-nowrap shrink-0"
            >
              Administration
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                switchRole('student');
                setStudentMode('register');
                document.getElementById('portals')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Student Register
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main id="top" className="flex-1">
        <section
          id="portals"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Institutional Hero Panel */}
            <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="relative h-64 sm:h-80 lg:h-96 bg-[#0F2942] overflow-hidden">
                {!bannerFailed ? (
                  <img
                    src={CAMPUS_BANNER_URL}
                    alt="Dr. Thimmaiah Institute of Technology Campus"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#0F2942] via-blue-900 to-slate-800 flex items-center justify-center">
                    <Building2 className="h-16 w-16 text-white/30" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-transparent flex flex-col justify-end p-6 sm:p-8">
                  <p className="text-xs font-medium text-blue-200 tracking-wide mb-2">
                    Office of Student Affairs &amp; Academic Governance
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight [text-wrap:balance] max-w-2xl">
                    Student Complaint Management System
                  </h1>
                  <p className="mt-3 text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
                    Submit campus, laboratory, hostel, and academic grievances confidentially.
                    Faculty resolve cases by department and semester while student identity stays protected.
                  </p>
                </div>
              </div>

              <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-3 gap-6 bg-white">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0" />
                    <span>Identity Masked</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Names, USNs, and emails are stripped at the server before faculty ever query complaints.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <CheckCircle2 className="h-4 w-4 text-blue-700 shrink-0" />
                    <span>Full Tracking</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Every submission receives a unique Complaint ID with live status alerts and resolution notes.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <UserCheck className="h-4 w-4 text-blue-700 shrink-0" />
                    <span>Role Governance</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Separate portals for Students, Faculty reviewers, and authorized College Administrators.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Authentication Panel */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="mb-6">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Portal Sign In
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Select your institutional role to access your dashboard.
                  </p>
                </div>

                {/* Role Switcher */}
                <div
                  className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
                  role="tablist"
                  aria-label="Portal Role Selector"
                >
                  {(['student', 'faculty', 'admin'] as UserRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      role="tab"
                      aria-selected={selectedRole === role}
                      onClick={() => switchRole(role)}
                      className={`py-2 px-3 text-xs sm:text-sm font-medium rounded-md transition-colors capitalize cursor-pointer whitespace-nowrap ${
                        selectedRole === role
                          ? 'bg-white text-blue-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800"
                  >
                    {error}
                  </div>
                )}

                {/* STUDENT PORTAL */}
                {selectedRole === 'student' && (
                  <div>
                    <div className="flex items-center gap-4 border-b border-slate-200 mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          setStudentMode('login');
                          setError(null);
                        }}
                        className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                          studentMode === 'login'
                            ? 'border-blue-700 text-blue-800'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Student Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudentMode('register');
                          setError(null);
                        }}
                        className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                          studentMode === 'register'
                            ? 'border-blue-700 text-blue-800'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        New Student Registration
                      </button>
                    </div>

                    {studentMode === 'login' ? (
                      <form onSubmit={handleLoginSubmit} className="space-y-4">
                        {setupStatus && setupStatus.studentCount === 0 && (
                          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 leading-relaxed flex flex-col gap-2">
                            <span>
                              No student accounts are registered yet. Register first to get your
                              student login.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setStudentMode('register');
                                setError(null);
                              }}
                              className="self-start font-semibold text-blue-800 underline hover:text-blue-950 cursor-pointer"
                            >
                              Create Student Account Now
                            </button>
                          </div>
                        )}
                        <div>
                          <label
                            htmlFor="student-login-email"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            College Email Address
                          </label>
                          <input
                            id="student-login-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="student@drtit.edu.in"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="student-login-password"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            Password
                          </label>
                          <div className="relative">
                            <input
                              id="student-login-password"
                              type={showLoginPassword ? 'text' : 'password'}
                              required
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                            <button
                              type="button"
                              onClick={() => setShowLoginPassword((s) => !s)}
                              className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                              aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                            >
                              {showLoginPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          {submitting ? 'Signing In...' : 'Sign In to Student Dashboard'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleStudentRegister} className="space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label
                              htmlFor="reg-name"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Full Name
                            </label>
                            <input
                              id="reg-name"
                              type="text"
                              required
                              minLength={2}
                              maxLength={100}
                              value={regName}
                              onChange={(e) => setRegName(e.target.value)}
                              placeholder="Aarav Sharma"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="reg-usn"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              University Seat No. (USN)
                            </label>
                            <input
                              id="reg-usn"
                              type="text"
                              required
                              minLength={4}
                              maxLength={20}
                              value={regUsn}
                              onChange={(e) => setRegUsn(e.target.value.toUpperCase())}
                              placeholder="1DT23CS042"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="reg-email"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            College Email Address
                          </label>
                          <input
                            id="reg-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="aarav.cs23@drtit.edu.in"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          <div className="sm:col-span-2">
                            <label
                              htmlFor="reg-dept"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Department
                            </label>
                            <select
                              id="reg-dept"
                              value={regDept}
                              onChange={(e) => setRegDept(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            >
                              {STUDENT_DEPARTMENTS.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor="reg-sem"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Semester
                            </label>
                            <select
                              id="reg-sem"
                              value={regSemester}
                              onChange={(e) => setRegSemester(Number(e.target.value))}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            >
                              {SEMESTERS.map((sem) => (
                                <option key={sem} value={sem}>
                                  Sem {sem}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="reg-password"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Password (min. 8 characters)
                          </label>
                          <div className="relative">
                            <input
                              id="reg-password"
                              type={showRegPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              maxLength={128}
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              placeholder="Create a strong password"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegPassword((s) => !s)}
                              className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                              aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                            >
                              {showRegPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          {submitting ? 'Creating Account...' : 'Create Student Account'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* FACULTY PORTAL */}
                {selectedRole === 'faculty' && (
                  <div>
                    <div className="flex items-center gap-4 border-b border-slate-200 mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          setFacultyMode('login');
                          setError(null);
                        }}
                        className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                          facultyMode === 'login'
                            ? 'border-blue-700 text-blue-800'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Faculty Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFacultyMode('register');
                          setError(null);
                        }}
                        className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                          facultyMode === 'register'
                            ? 'border-blue-700 text-blue-800'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Create Faculty Account
                      </button>
                    </div>

                    {facultyMode === 'login' ? (
                      <div className="space-y-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed">
                          Sign in with your registered Gmail or official college email. Student
                          names, USNs, and email addresses are never visible in the faculty workspace.
                        </div>
                        {setupStatus && setupStatus.facultyCount === 0 && (
                          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 leading-relaxed flex flex-col gap-2">
                            <span>
                              No faculty accounts exist yet. Create your faculty account with your
                              Gmail or college email to get started.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFacultyMode('register');
                                setError(null);
                              }}
                              className="self-start font-semibold text-blue-800 underline hover:text-blue-950 cursor-pointer"
                            >
                              Create Faculty Account Now
                            </button>
                          </div>
                        )}
                        <form onSubmit={handleLoginSubmit} className="space-y-4">
                          <div>
                            <label
                              htmlFor="faculty-email"
                              className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                              Gmail or College Email
                            </label>
                            <input
                              id="faculty-email"
                              type="email"
                              autoComplete="email"
                              required
                              value={loginEmail}
                              onChange={(e) => setLoginEmail(e.target.value)}
                              placeholder="faculty.name@gmail.com"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="faculty-password"
                              className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                              Password
                            </label>
                            <div className="relative">
                              <input
                                id="faculty-password"
                                type={showLoginPassword ? 'text' : 'password'}
                                required
                                value={loginPassword}
                                onChange={(e) => setLoginPassword(e.target.value)}
                                placeholder="Enter faculty password"
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              />
                              <button
                                type="button"
                                onClick={() => setShowLoginPassword((s) => !s)}
                                className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                              >
                                {showLoginPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                          >
                            {submitting ? 'Signing In...' : 'Sign In to Faculty Dashboard'}
                          </button>
                        </form>
                      </div>
                    ) : (
                      <form onSubmit={handleFacultyRegister} className="space-y-3.5">
                        <div>
                          <label
                            htmlFor="fac-reg-name"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Faculty Full Name
                          </label>
                          <input
                            id="fac-reg-name"
                            type="text"
                            required
                            minLength={2}
                            maxLength={100}
                            value={facName}
                            onChange={(e) => setFacName(e.target.value)}
                            placeholder="Prof. Anitha Gowda"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="fac-reg-email"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Gmail or College Email Address
                          </label>
                          <input
                            id="fac-reg-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={facEmail}
                            onChange={(e) => setFacEmail(e.target.value)}
                            placeholder="faculty.name@gmail.com"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="fac-reg-dept"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Department
                          </label>
                          <select
                            id="fac-reg-dept"
                            value={facDept}
                            onChange={(e) => setFacDept(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          >
                            {DEPARTMENTS.map((dept) => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="fac-reg-password"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Password (min. 8 characters)
                          </label>
                          <div className="relative">
                            <input
                              id="fac-reg-password"
                              type={showFacPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              maxLength={128}
                              value={facPassword}
                              onChange={(e) => setFacPassword(e.target.value)}
                              placeholder="Create a secure password"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                            <button
                              type="button"
                              onClick={() => setShowFacPassword((s) => !s)}
                              className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                              aria-label={showFacPassword ? 'Hide password' : 'Show password'}
                            >
                              {showFacPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          {submitting
                            ? 'Creating Faculty Account...'
                            : 'Create Faculty Account & Sign In'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* ADMIN PORTAL */}
                {selectedRole === 'admin' && (
                  <div className="space-y-4">
                    {showAdminBootstrap ? (
                      <>
                        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 leading-relaxed">
                          <strong>Initial Setup:</strong> No administrator account exists yet.
                          Create the primary college administrator account below. This setup form locks
                          automatically once claimed.
                        </div>
                        <form onSubmit={handleAdminSetup} className="space-y-3.5">
                          <div>
                            <label
                              htmlFor="setup-admin-name"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Administrator Name
                            </label>
                            <input
                              id="setup-admin-name"
                              type="text"
                              required
                              minLength={2}
                              maxLength={100}
                              value={adminName}
                              onChange={(e) => setAdminName(e.target.value)}
                              placeholder="Dr. Kavitha Rao"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="setup-admin-email"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Official Admin Email
                            </label>
                            <input
                              id="setup-admin-email"
                              type="email"
                              required
                              value={adminEmail}
                              onChange={(e) => setAdminEmail(e.target.value)}
                              placeholder="admin@drtit.edu.in"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="setup-admin-password"
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Administrator Password (min. 8 characters)
                            </label>
                            <input
                              id="setup-admin-password"
                              type="password"
                              required
                              minLength={8}
                              maxLength={128}
                              value={adminPassword}
                              onChange={(e) => setAdminPassword(e.target.value)}
                              placeholder="Set a secure password"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                          >
                            {submitting
                              ? 'Initializing Administrator...'
                              : 'Claim Administrator Account'}
                          </button>
                        </form>
                      </>
                    ) : (
                      <>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed flex items-start gap-2.5">
                          <Lock className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                          <span>
                            Restricted access for authorized college governance personnel only.
                          </span>
                        </div>
                        <form onSubmit={handleLoginSubmit} className="space-y-4">
                          <div>
                            <label
                              htmlFor="admin-email"
                              className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                              Administrator Email
                            </label>
                            <input
                              id="admin-email"
                              type="email"
                              autoComplete="email"
                              required
                              value={loginEmail}
                              onChange={(e) => setLoginEmail(e.target.value)}
                              placeholder="admin@drtit.edu.in"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="admin-password"
                              className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                              Password
                            </label>
                            <div className="relative">
                              <input
                                id="admin-password"
                                type={showLoginPassword ? 'text' : 'password'}
                                required
                                value={loginPassword}
                                onChange={(e) => setLoginPassword(e.target.value)}
                                placeholder="Enter administrator password"
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              />
                              <button
                                type="button"
                                onClick={() => setShowLoginPassword((s) => !s)}
                                className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                              >
                                {showLoginPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                          >
                            {submitting ? 'Signing In...' : 'Sign In to Admin Console'}
                          </button>
                        </form>
                      </>
                    )}
                  </div>
                )}
              </div>

              <p className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
                All credentials are hashed with salted scrypt on the server and protected by role-based access control.
              </p>
            </div>
          </div>
        </section>

        {/* Privacy & Role Access Architecture Section */}
        <section
          id="privacy-model"
          className="border-t border-slate-200 bg-white py-12 lg:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-8">
              <h2 className="font-display text-2xl font-bold text-slate-900 [text-wrap:balance]">
                Server-Enforced Student Anonymity
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Privacy is enforced inside the backend database queries and attachment routes, not
                merely hidden in the browser interface.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <p className="text-xs font-medium text-blue-700 mb-1">01. Student View</p>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Private Tracking &amp; Alerts
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Students register with their USN, department, and semester. Queries strictly
                  filter by their authenticated user ID so they only see their own complaints and
                  status updates.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <p className="text-xs font-medium text-blue-700 mb-1">02. Faculty View</p>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Zero Identifying Fields
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Faculty APIs exclude student names, USNs, emails, and original attachment
                  filenames. Only Complaint ID, category, department, semester, description, and
                  status are returned.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <p className="text-xs font-medium text-blue-700 mb-1">03. Admin Governance</p>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Authorized Oversight
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Authorized college administrators manage faculty and student accounts, assign
                  complaints across departments, manage categories, and export department reports.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Complaint Categories Directory */}
        <section
          id="categories"
          className="border-t border-slate-200 bg-slate-50 py-12 lg:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-8">
              <h2 className="font-display text-2xl font-bold text-slate-900 [text-wrap:balance]">
                Supported Grievance Categories
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Students can classify complaints across academic, infrastructure, residential, and
                welfare areas.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {categories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between"
                >
                  <div>
                    <p className="font-mono text-xs text-slate-400 tabular-nums mb-1.5">
                      {String(idx + 1).padStart(2, '0')}
                    </p>
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {cat.name}
                    </h3>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {cat.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            Dr. Thimmaiah Institute of Technology — Student Complaint Management System
          </span>
          <span>Confidential Grievance &amp; Academic Governance Portal</span>
        </div>
      </footer>
    </div>
  );
}
