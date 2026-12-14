import React, { useState, useEffect } from 'react';
import LandingPage from './components/LandingPage';
import StudentDashboard from './components/StudentDashboard';
import AdminDashboard from './components/AdminDashboard';
import StaffDashboard from './components/StaffDashboard';
import Footer from './components/Footer';
import { api, getToken, clearToken } from './utils/api';
import { BookOpen, AlertCircle } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<any | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [initError, setInitError] = useState<string>('');

  useEffect(() => {
    const verifySession = async () => {
      const token = getToken();
      if (!token) {
        setCheckingSession(false);
        return;
      }

      try {
        const res = await api.getMe();
        setUser(res.user);
      } catch (err: any) {
        console.error('Session verification expired or failed:', err);
        clearToken();
        setUser(null);
      } finally {
        setCheckingSession(false);
      }
    };

    verifySession();
  }, []);

  const handleLoginSuccess = (loggedInUser: any) => {
    setUser(loggedInUser);
  };

  const handleLogout = () => {
    setUser(null);
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="p-3 bg-blue-600 rounded-2xl inline-block shadow-lg shadow-blue-100">
            <BookOpen className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-lg font-bold text-slate-800 tracking-tight">University Library System</h1>
          <div className="flex items-center gap-1.5 justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
            <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
            <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
          </div>
          <p className="text-xs text-slate-400 font-medium pt-1">Checking active session credentials...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="font-sans antialiased bg-slate-50 min-h-screen flex flex-col">
      <div className="flex-1 flex flex-col">
        {user ? (
          user.role === 'admin' ? (
            <AdminDashboard admin={user} onLogout={handleLogout} />
          ) : user.role === 'staff' ? (
            <StaffDashboard staff={user} onLogout={handleLogout} />
          ) : (
            <StudentDashboard student={user} onLogout={handleLogout} />
          )
        ) : (
          <LandingPage onLoginSuccess={handleLoginSuccess} />
        )}
      </div>
      <Footer />
    </div>
  );
}
