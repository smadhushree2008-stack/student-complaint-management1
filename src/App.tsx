import { useState } from 'react';
import { AuthPortal } from './components/AuthPortal';
import { StudentDashboard } from './components/StudentDashboard';
import { FacultyDashboard } from './components/FacultyDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import type { AuthUser } from './types';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  function handleAuthenticated(nextToken: string, nextUser: AuthUser) {
    setToken(nextToken);
    setUser(nextUser);
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
  }

  if (!token || !user) {
    return <AuthPortal onAuthenticated={handleAuthenticated} />;
  }

  if (user.role === 'student') {
    return <StudentDashboard token={token} user={user} onLogout={handleLogout} />;
  }

  if (user.role === 'faculty') {
    return <FacultyDashboard token={token} user={user} onLogout={handleLogout} />;
  }

  return <AdminDashboard token={token} user={user} onLogout={handleLogout} />;
}
