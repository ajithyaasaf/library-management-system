import React, { useState } from 'react';
import { BookOpen, User, ShieldCheck, Mail, Phone, Lock, Calendar, ClipboardList, BookMarked, Landmark, Zap } from 'lucide-react';
import { api, setToken } from '../utils/api';
import {
  UG_DEPARTMENTS,
  PG_DEPARTMENTS,
  STAFF_SELECTABLE_DEPARTMENTS,
} from '../constants';

interface LandingPageProps {
  onLoginSuccess: (user: any) => void;
}

export default function LandingPage({ onLoginSuccess }: LandingPageProps) {
  const [activeTab, setActiveTab] = useState<'student' | 'admin' | 'staff'>('student');
  const [isRegister, setIsRegister] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');

  // Form states
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffLevel, setStaffLevel] = useState<'UG' | 'PG'>('UG');
  const [staffDepartment, setStaffDepartment] = useState<string>(STAFF_SELECTABLE_DEPARTMENTS[1]);
  
  const [registerNum, setRegisterNum] = useState('');

  const [studentName, setStudentName] = useState('');
  const [department, setDepartment] = useState<string>(UG_DEPARTMENTS[0]);
  const [studentLevel, setStudentLevel] = useState<'UG' | 'PG'>('UG');
  const [year, setYear] = useState('First Year');

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError('Please fill in all fields.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.loginAdmin({ username, password });
      setToken(res.token);
      setSuccess('Admin login successful! Accessing portal...');
      setTimeout(() => {
        onLoginSuccess(res.user);
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerNum || !password) {
      setError('Please fill in all fields.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.loginStudent({ register_number: registerNum, password });
      setToken(res.token);
      setSuccess('Student login successful! Redirecting...');
      setTimeout(() => {
        onLoginSuccess(res.user);
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Invalid Register Number or Password');
    } finally {
      setLoading(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffEmail || !staffPassword) {
      setError('Please fill in all fields.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.loginStaff({ email: staffEmail, password: staffPassword, department: staffDepartment });
      setToken(res.token);
      setSuccess('Staff login successful! Redirecting...');
      setTimeout(() => {
        onLoginSuccess(res.user);
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Invalid staff credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleStudentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerNum || !studentName || !email || !password) {
      setError('Please fill in all required fields (*).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.registerStudent({
        register_number: registerNum,
        name: studentName,
        department,
        year,
        email,
        phone,
        password
      });

      setToken(res.token);
      setSuccess('Registration successful! Opening student portal...');
      setTimeout(() => {
        onLoginSuccess(res.user);
      }, 1200);
    } catch (err: any) {
      setError(err.message || 'Registration failed. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDevQuickLogin = async (role: 'student' | 'staff' | 'admin') => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await api.devLogin(role);
      setToken(res.token);
      setSuccess(`Dev ${role} login successful! Opening portal...`);
      setTimeout(() => {
        onLoginSuccess(res.user);
      }, 300);
    } catch (err: any) {
      setError(err.message || 'Dev quick login failed');
    } finally {
      setLoading(false);
    }
  };

  const renderDevQuickLogin = (role: 'student' | 'staff' | 'admin', label: string) => {
    if (!import.meta.env.DEV) return null;
    return (
      <div className="pt-4 mt-4 border-t border-slate-100">
        <button
          type="button"
          disabled={loading}
          onClick={() => handleDevQuickLogin(role)}
          className="w-full bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold py-2.5 px-3 rounded-xl transition-all text-xs flex items-center justify-center gap-2"
        >
          <Zap className="w-4 h-4 text-amber-600" />
          {label}
        </button>
      </div>
    );
  };

  return (
    <div className="flex-1 flex items-center justify-center bg-slate-50 p-3 sm:p-6 md:p-8" id="landing-page">
      <div className="w-full max-w-5xl bg-white rounded-2xl shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 md:min-h-[600px]">
        
        {/* Left Side: Branding Banner */}
        <div className="md:col-span-5 bg-slate-900 p-6 sm:p-8 flex flex-col justify-between text-white relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.15),transparent_50%)]" />
          
          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600/30 rounded-xl border border-blue-500/30">
                <Landmark className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <span className="font-bold tracking-tight text-lg text-white">SANKARA COLLEGE</span>
                <p className="text-[10px] tracking-widest text-blue-300 font-semibold">LIBRARY MANAGEMENT SYSTEM</p>
              </div>
            </div>
          </div>

          <div className="my-6 md:my-12 relative z-10">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-3 sm:mb-4">
              Library <br />
              <span className="text-blue-400">Management</span> System
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-sm">
              Access college textbooks, check live physical shelf availability, submit book requests, and view outstanding dues. All in one unified portal.
            </p>
            
            <div className="mt-5 md:mt-8 space-y-2.5 sm:space-y-4">
              <div className="flex items-center gap-3 text-xs text-slate-300">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Instant Online Borrow Requests</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-300">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span>Automated Return Deadline Alerts</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-300">
                <div className="w-2 h-2 rounded-full bg-purple-500" />
                <span>Student Register Integration</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 border-t border-slate-700/50 pt-4 text-[11px] text-slate-400 flex justify-between items-center">
            <span>Powered by secure JWT Auth</span>
            <span>Version 4.2</span>
          </div>
        </div>

        {/* Right Side: Active Forms */}
        <div className="md:col-span-7 p-5 sm:p-8 md:p-10 flex flex-col justify-center bg-white">
          
          {/* Module Tab Selector */}
          <div className="flex bg-slate-100 p-1 sm:p-1.5 rounded-xl mb-6 sm:mb-8 gap-1" id="role-tab-selector">
            <button
              onClick={() => {
                setActiveTab('student');
                setIsRegister(false);
                setError('');
                setSuccess('');
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                activeTab === 'student'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-950'
              }`}
            >
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Student<span className="hidden sm:inline"> Portal</span></span>
            </button>
            <button
              onClick={() => {
                setActiveTab('admin');
                setIsRegister(false);
                setError('');
                setSuccess('');
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-950'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Admin<span className="hidden sm:inline"> Portal</span></span>
            </button>
            <button
              onClick={() => {
                setActiveTab('staff');
                setIsRegister(false);
                setError('');
                setSuccess('');
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                activeTab === 'staff'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-950'
              }`}
            >
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Staff<span className="hidden sm:inline"> Portal</span></span>
            </button>
          </div>

          {/* Error and Success Banners */}
          {error && (
            <div className="mb-4 p-3 bg-rose-50 text-rose-700 border border-rose-100 rounded-xl text-xs flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 p-3 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-xl text-xs flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              {success}
            </div>
          )}

          {/* Student Portal Forms */}
          {activeTab === 'student' && (
            <div>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">
                  {isRegister ? 'Create College Student Account' : 'Student Authentication'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {isRegister
                    ? 'Enter your official university details below to register'
                    : 'Access borrowing history, review deadlines, and search catalog'}
                </p>
              </div>

              {isRegister ? (
                /* Registration Form */
                <form onSubmit={handleStudentRegister} className="space-y-4" id="register-form">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">REGISTER NUMBER *</label>
                      <div className="relative">
                        <ClipboardList className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={registerNum}
                          onChange={(e) => setRegisterNum(e.target.value)}
                          placeholder="e.g. CS202601"
                          className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">FULL NAME *</label>
                      <div className="relative">
                        <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={studentName}
                          onChange={(e) => setStudentName(e.target.value)}
                          placeholder="e.g. Jane Doe"
                          className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">DEPARTMENT *</label>
                      <select
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      >
                        {(studentLevel === 'UG' ? UG_DEPARTMENTS : PG_DEPARTMENTS).map((dept) => (
                          <option key={dept} value={dept}>{dept}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">PROGRAM *</label>
                      <select
                        value={studentLevel}
                        onChange={(e) => {
                          const next = e.target.value as 'UG' | 'PG';
                          setStudentLevel(next);
                          setDepartment(next === 'UG' ? UG_DEPARTMENTS[0] : PG_DEPARTMENTS[0]);
                          setYear('First Year');
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      >
                        <option value="UG">UG</option>
                        <option value="PG">PG</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">ACADEMIC YEAR *</label>
                      <select
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      >
                        <option>First Year</option>
                        <option>Second Year</option>
                        {studentLevel === 'UG' && <option>Third Year</option>}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">OFFICIAL EMAIL *</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. student@college.edu"
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">PHONE NUMBER</label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+1 555-0100"
                          className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">PASSWORD *</label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-slate-900 hover:bg-blue-600 text-white font-medium py-2.5 rounded-xl transition-all text-xs flex items-center justify-center gap-2 mt-4"
                  >
                    {loading ? 'Creating Account...' : 'Complete Register & Login'}
                  </button>

                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRegister(false);
                        setError('');
                        setSuccess('');
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      Already registered? Student Login here
                    </button>
                  </div>
                </form>
              ) : (
                /* Student Login Form */
                <form onSubmit={handleStudentLogin} className="space-y-4" id="student-login-form">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">COLLEGE REGISTER NUMBER</label>
                    <div className="relative">
                      <ClipboardList className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={registerNum}
                        onChange={(e) => setRegisterNum(e.target.value)}
                        placeholder="e.g. CS202601"
                        className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">PASSWORD</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-xl transition-all text-xs flex items-center justify-center gap-2 mt-4 shadow-md shadow-blue-200"
                  >
                    {loading ? 'Authenticating...' : 'Sign In to Student Account'}
                  </button>

                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRegister(true);
                        setError('');
                        setSuccess('');
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      New to library? Register your student profile
                    </button>
                  </div>

                  {renderDevQuickLogin('student', 'Dev Quick Login — Student (CS202601)')}
                </form>
              )}
            </div>
          )}

          {/* Staff Portal Form */}
          {activeTab === 'staff' && (
            <div>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">Staff Portal</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Book catalog access and request management for library staff.
                </p>
              </div>

              <form onSubmit={handleStaffLogin} className="space-y-4" id="staff-login-form">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">STAFF EMAIL</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="e.g. name@sankara.ac.in"
                      className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div className="mt-3">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">DEPARTMENT</label>
                    <select
                      value={staffDepartment}
                      onChange={(e) => setStaffDepartment(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    >
                      {STAFF_SELECTABLE_DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-slate-400 mt-1">Department is saved to your staff profile automatically.</p>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">PASSWORD</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>


                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-xl transition-all text-xs flex items-center justify-center gap-2 mt-4 shadow-md shadow-blue-200"
                >
                  {loading ? 'Authenticating Staff...' : 'Staff Sign In'}
                </button>

                {renderDevQuickLogin('staff', 'Dev Quick Login — Staff (librarystaff@sankara.ac.in)')}
              </form>
            </div>
          )}

          {/* Admin Portal Form */}
          {activeTab === 'admin' && (
            <div>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">Library Administration</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Secure administration terminal. Verify student borrows, approve books, configure stock, and run daily reminder checks.
                </p>
              </div>

              <form onSubmit={handleAdminLogin} className="space-y-4" id="admin-login-form">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">ADMINISTRATOR USERNAME</label>
                  <div className="relative">
              <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. sankaralibraryadmin@sankara.ac.in"
                      className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">PASSWORD</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-2.5 rounded-xl transition-all text-xs flex items-center justify-center gap-2 mt-4 shadow-md shadow-slate-300"
                >
                  {loading ? 'Authenticating Admin...' : 'Secure Admin Sign In'}
                </button>

                {renderDevQuickLogin('admin', 'Dev Quick Login — Admin (sankaralibraryadmin@sankara.ac.in)')}
              </form>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
