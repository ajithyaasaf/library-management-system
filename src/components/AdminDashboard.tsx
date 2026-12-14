import React, { useState, useEffect } from 'react';
import { 
  Book, Plus, Edit2, Trash2, ClipboardCheck, History, LogOut, Check, X, 
  Users, AlertTriangle, Mail, RefreshCw, BarChart2, BookOpen, Search, Filter, 
  Settings, Award, DollarSign, Calendar, QrCode, FileSpreadsheet, Activity
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell 
} from 'recharts';
import { api, clearToken } from '../utils/api';
import { BOOK_CATEGORIES } from '../constants';
import { Book as BookType, DashboardStats } from '../types';
import UsersPanel from './UsersPanel';
interface AdminDashboardProps {
  admin: any;
  onLogout: () => void;
}

export default function AdminDashboard({ admin, onLogout }: AdminDashboardProps) {
const [activeTab, setActiveTab] = useState<'stats' | 'books' | 'requests' | 'loans' | 'lost' | 'students' | 'logs'>('stats');

  // Lost/Damaged resolution modal state
  const [resolveItem, setResolveItem] = useState<any>(null);
  const [settlementAmount, setSettlementAmount] = useState<number>(0);
  const [settlementMessage, setSettlementMessage] = useState('We\'re sorry for the inconvenience caused.');
  const [resolveLoading, setResolveLoading] = useState(false);  
  // States loaded from API
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [books, setBooks] = useState<BookType[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [reports, setReports] = useState<any>({ activityLogs: [], emailLogs: [], chartsData: [] });
  
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');

  // Book CRUD and search states
  const [bookSearch, setBookSearch] = useState('');
  const [showAddBook, setShowAddBook] = useState(false);
  const [editingBook, setEditingBook] = useState<BookType | null>(null);
  
  // Book form state
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [category, setCategory] = useState<string>(BOOK_CATEGORIES[3]);
  const [isbn, setIsbn] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [shelf, setShelf] = useState('');
  const [cover, setCover] = useState('');

  // Request Remark rejection modal
  const [rejectionRequest, setRejectionRequest] = useState<any | null>(null);
  const [remark, setRemark] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, booksRes, requestsRes, loansRes, studentsRes, staffsRes, reportsRes] = await Promise.all([
        api.getStats(),
        api.getBooks(),
        api.getRequests(),
        api.getHistory(),
        api.getStudents(),
        api.getStaffs(),
        api.getReports()
      ]);

      setStats(statsRes);
      setBooks(booksRes);
      setRequests(requestsRes);
      setLoans(loansRes);
      setStudents(studentsRes);
      setStaffList(staffsRes);
      setReports(reportsRes);
    } catch (err: any) {
      setError(err.message || 'Failed to sync administrator data panels.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Handle Add Book
  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) {
      setError('Please enter the book title.');
      return;
    }
    setError('');
    setSuccess('');
    try {
      const payload = {
        book_title: title,
        author: author || '',
        publisher: publisher || '',
        category,
        ISBN: isbn || '',
        total_quantity: Number(quantity),
        shelf_number: shelf || '',
        book_cover: cover || undefined
      };

      if (editingBook) {
        await api.editBook(editingBook.book_id, payload);
        setSuccess(`"${title}" has been updated successfully!`);
        setEditingBook(null);
      } else {
        await api.addBook(payload);
        setSuccess(`"${title}" has been added to library stock!`);
      }
      
      // Reset
      setTitle('');
      setAuthor('');
      setPublisher('');
      setIsbn('');
      setQuantity(1);
      setShelf('');
      setCover('');
      setShowAddBook(false);
      
      loadData();
    } catch (err: any) {
      setError(err.message || 'Action failed.');
    }
  };

  // Handle Delete Book
  const handleDeleteBook = async (id: string) => {
    if (!window.confirm('Are you sure you want to permanently delete this book from the college records? All associated requests will be cleaned.')) return;
    try {
      await api.deleteBook(id);
      setSuccess('Book removed successfully.');
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to delete book');
    }
  };

  // Open Edit Form
  const startEditBook = (book: BookType) => {
    setEditingBook(book);
    setTitle(book.book_title);
    setAuthor(book.author);
    setPublisher(book.publisher || '');
    setCategory(book.category);
    setIsbn(book.ISBN);
    setQuantity(book.total_quantity);
    setShelf(book.shelf_number);
    setCover(book.book_cover || '');
    setShowAddBook(true);
  };

  // Handle Approve request
  const handleApproveRequest = async (id: string) => {
    try {
      await api.approveRequest(id);
      setSuccess('Request approved! Book allocation updated and notification mail sent.');
      loadData();
    } catch (err: any) {
      setError(err.message || 'Approval failed');
    }
  };

  // Handle Reject request
  const handleRejectRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionRequest) return;
    try {
      await api.rejectRequest(rejectionRequest.request_id, remark);
      setSuccess('Request rejected. Student notified via mail.');
      setRejectionRequest(null);
      setRemark('');
      loadData();
    } catch (err: any) {
      setError(err.message || 'Rejection failed');
    }
  };

  // Handle Mark Returned / Finalize Return
  const handleProcessReturn = async (id: string) => {
    try {
      const res = await api.returnBook(id);
      setSuccess(`Processed successfully! Amount charged: ₹${res.fine}.`);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to process return');
    }
  };

  // Export report to CSV
  const handleExportCSV = () => {
    const csvEscape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csvContent = "data:text/csv;charset=utf-8," 
      + ["Book ID,Title,Author,Category,Shelf,ISBN,Total,Available"].join(",") + "\n"
      + books.map(b => [
          csvEscape(b.book_id),
          csvEscape(b.book_title),
          csvEscape(b.author),
          csvEscape(b.category),
          csvEscape(b.shelf_number),
          csvEscape(b.ISBN),
          b.total_quantity,
          b.available_quantity
        ].join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `college_library_stock_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Trigger Scanner Check
  const handleTriggerScanner = async () => {
    setLoading(true);
    try {
      const res = await api.triggerReminders();
      setSuccess(`Daily scan execution successful! Notifications processed: ${res.remindersSent}, newly marked overdue: ${res.overdueMarked}`);
      loadData();
    } catch (err: any) {
      setError('Overdue scanner execution crashed.');
    } finally {
      setLoading(false);
    }
  };
  const handleResolveLostDamaged = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveItem) return;
    if (settlementAmount < 0 || Number.isNaN(settlementAmount)) {
      setError('Please enter a valid fine amount.');
      return;
    }
    setResolveLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.adminSetSettlement({
        borrow_id: resolveItem.borrow_id,
        settlement_amount: settlementAmount,
        settlement_apology_message: settlementMessage
      });
      setSuccess('Fine recorded and the requester has been notified by email.');
      setResolveItem(null);
      setSettlementAmount(0);
      setSettlementMessage('We\'re sorry for the inconvenience caused.');
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to record settlement');
    } finally {
      setResolveLoading(false);
    }
  };

  // Filtering books on Admin search
  const filteredBooks = books.filter(b => 
    b.book_title.toLowerCase().includes(bookSearch.toLowerCase()) ||
    b.author.toLowerCase().includes(bookSearch.toLowerCase()) ||
    b.ISBN.includes(bookSearch)
  );

  const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#3b82f6'];

  return (
    <div className="flex-1 bg-slate-50 flex flex-col font-sans" id="admin-dashboard">
      
      {/* Header Bar */}
      <header className="bg-white border-b border-slate-200 text-slate-800 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-xl">
              <Settings className="w-5 h-5 text-white animate-spin-slow" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-base block text-slate-900">CAMPUS LIBRARY</span>
              <p className="text-[10px] text-blue-600 tracking-widest font-semibold uppercase">Admin Terminal</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:block text-right pr-4 border-r border-slate-200">
              <span className="text-xs font-semibold text-slate-600">Signed in as <strong className="text-slate-900">{admin.username}</strong></span>
              <p className="text-[10px] text-slate-400">Library Administrator</p>
            </div>

            <button
              onClick={() => {
                clearToken();
                onLogout();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-100/50 font-semibold border border-rose-200 hover:border-rose-300 rounded-xl transition-all bg-rose-50/50"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
        
        {/* Navigation Selector Tabs */}
        <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm flex overflow-x-auto no-scrollbar gap-1" id="admin-tab-bar">
          <button
            onClick={() => setActiveTab('stats')}
            className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'stats' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
            }`}
          >
            <BarChart2 className="w-4 h-4 shrink-0" />
            Dashboard Stats
          </button>
          <button
            onClick={() => setActiveTab('books')}
            className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'books' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
            }`}
          >
            <Book className="w-4 h-4 shrink-0" />
            Manage Books
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'requests' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            Borrow Requests
            {requests.filter(r => r.status === 'pending').length > 0 && (
              <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${activeTab === 'requests' ? 'bg-white text-blue-600' : 'bg-blue-600 text-white'}`}>
                {requests.filter(r => r.status === 'pending').length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('loans')}
            className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'loans' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            Active Loans & History
          </button>
          <button
            onClick={() => setActiveTab('lost')}
            className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'lost' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Lost/Damaged
            {loans.filter((l: any) => l.status === 'lost_pending_admin' || l.status === 'damaged_pending_admin').length > 0 && (
              <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${activeTab === 'lost' ? 'bg-white text-rose-600' : 'bg-rose-600 text-white'}`}>
                {loans.filter((l: any) => l.status === 'lost_pending_admin' || l.status === 'damaged_pending_admin').length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('students')}
            className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'students' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            Users Directory
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'logs' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
            }`}
          >
            <Activity className="w-4 h-4 shrink-0" />
            Activity Logs
          </button>
        </div>

        {/* Global Feedback Banners */}
        {error && (
          <div className="p-3.5 bg-rose-50 border border-rose-100 rounded-xl text-rose-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="font-semibold">{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-800 text-xs flex items-center gap-2">
            <Check className="w-4.5 h-4.5 text-emerald-500 shrink-0" />
            <span className="font-semibold">{success}</span>
          </div>
        )}

        {/* --- VIEW 1: Statistics Dashboard --- */}
        {activeTab === 'stats' && (
          <div className="space-y-6">
            
            {/* Stats Bento Grid Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4 relative overflow-hidden">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Total Books</span>
                  <strong className="text-xl font-black text-slate-900 leading-tight">{stats?.totalBooks || 0}</strong>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Book className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Available</span>
                  <strong className="text-xl font-black text-slate-900 leading-tight">{stats?.availableBooks || 0}</strong>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Borrowed</span>
                  <strong className="text-xl font-black text-slate-900 leading-tight">{stats?.borrowedBooks || 0}</strong>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4 relative">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Requests</span>
                  <strong className="text-xl font-black text-slate-900 leading-tight">{stats?.pendingRequests || 0}</strong>
                </div>
                {Number(stats?.pendingRequests) > 0 && <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-amber-500 rounded-full animate-ping" />}
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Overdue</span>
                  <strong className="text-xl font-black text-slate-900 leading-tight">{stats?.overdueBooks || 0}</strong>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Students</span>
                  <strong className="text-xl font-black text-slate-900 leading-tight">{stats?.totalStudents || 0}</strong>
                </div>
              </div>

            </div>

            {/* Quick Actions Panel */}
            <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h4 className="font-bold text-sm">Automated Library Scanners</h4>
                <p className="text-xs text-slate-400 mt-1">Audit outstanding loans, update accrued overdues, and send email return notifications automatically.</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 w-full md:w-auto">
                <button
                  onClick={handleTriggerScanner}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-4 py-2.5 sm:py-2 text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-4 h-4" />
                  Run Daily Overdue Audit
                </button>
                <button
                  onClick={handleExportCSV}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold px-4 py-2.5 sm:py-2 text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Export Books Stock (CSV)
                </button>
              </div>
            </div>

            {/* Recharts Analytics Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Chart 1: Students by Department */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="font-bold text-slate-900 text-sm mb-4">Students by Department</h3>
                <div className="h-64">
                  {reports?.chartsData?.studentsByDepartment?.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={reports.chartsData.studentsByDepartment}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} barSize={25} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-center text-xs text-slate-400 pt-20">No student data recorded.</p>
                  )}
                </div>
              </div>

              {/* Chart 2: Books by Category */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="font-bold text-slate-900 text-sm mb-4 font-sans">Books by Category (Available Stock)</h3>
                <div className="min-h-64 flex flex-col justify-center">
                  {reports?.chartsData?.booksAvailableByCategory?.length > 0 ? (
                    <div className="flex flex-col sm:flex-row items-center justify-around gap-4">
                      <div className="w-40 h-40 shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={reports.chartsData.booksAvailableByCategory}
                              cx="50%"
                              cy="50%"
                              innerRadius={40}
                              outerRadius={60}
                              paddingAngle={5}
                              dataKey="available"
                            >
                              {reports.chartsData.booksAvailableByCategory.map((_: any, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-1.5">
                        {reports.chartsData.booksAvailableByCategory.map((d: any, idx: number) => (
                          <div key={d.name} className="flex items-center gap-2 text-[10px]">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                            <span className="font-medium text-slate-600">{d.name}</span>
                            <span className="font-bold text-slate-800">({d.available})</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-center text-xs text-slate-400 pt-20">No book stock data recorded.</p>
                  )}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* --- VIEW 2: Manage Books (CRUD) --- */}
        {activeTab === 'books' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            
            {/* Table Actions Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-50/50">
              <div className="relative max-w-sm w-full">
                <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                  placeholder="Search by title, author, ISBN..."
                  className="w-full pl-10 pr-3 py-1.5 border border-slate-200 rounded-xl bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <button
                onClick={() => {
                  setEditingBook(null);
                  setTitle('');
                  setAuthor('');
                  setPublisher('');
                  setCategory(BOOK_CATEGORIES[3]);
                  setIsbn('');
                  setQuantity(1);
                  setShelf('');
                  setCover('');
                  setShowAddBook(true);
                  setError('');
                }}
                className="bg-blue-600 hover:bg-slate-900 text-white font-semibold px-4.5 py-2 text-xs rounded-xl transition-all flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add New Book Stock
              </button>
            </div>

            {/* Books Management Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredBooks.map((book) => (
                <div key={book.book_id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 block">{book.book_title}</span>
                      <span className="text-[11px] text-slate-500">{book.author} • {book.publisher}</span>
                    </div>
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] rounded-md font-medium shrink-0">{book.category}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span>Shelf: <strong className="text-blue-600">{book.shelf_number || '—'}</strong></span>
                    <span className="font-mono text-slate-500">{book.ISBN || 'No ISBN'}</span>
                    <span className="font-bold">
                      {book.total_quantity} /{' '}
                      <span className={book.available_quantity > 0 ? 'text-emerald-600' : 'text-rose-500'}>
                        {book.available_quantity} avail
                      </span>
                    </span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => startEditBook(book)}
                      className="flex-1 py-1.5 px-3 bg-blue-50 text-blue-600 font-semibold rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => handleDeleteBook(book.book_id)}
                      className="flex-1 py-1.5 px-3 bg-rose-50 text-rose-600 font-semibold rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Books Management Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100/50 border-b border-slate-200 text-slate-500 text-[10px] uppercase font-bold tracking-wider">
                    <th className="p-4">Cover / Info</th>
                    <th className="p-4">Author / Publisher</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Shelf No.</th>
                    <th className="p-4">ISBN</th>
                    <th className="p-4 text-center">Quantities (Total / Avail)</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBooks.map((book) => (
                    <tr key={book.book_id} className="hover:bg-slate-50/30">
                      <td className="p-4">
                        <div className="flex items-center gap-3">

                          <div>
                            <span className="font-bold text-slate-900 text-xs block">{book.book_title}</span>
                            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">{book.book_id}</span>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="font-semibold text-slate-800 text-xs block">{book.author}</span>
                        <span className="text-[10px] text-slate-400">{book.publisher}</span>
                      </td>
                      <td className="p-4">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] rounded-md font-medium">{book.category}</span>
                      </td>
                      <td className="p-4 font-bold text-blue-600">{book.shelf_number}</td>
                      <td className="p-4 font-mono text-slate-500">{book.ISBN}</td>
                      <td className="p-4 text-center font-bold text-slate-800">
                        {book.total_quantity} <span className="text-slate-300 mx-1">/</span> 
                        <span className={book.available_quantity > 0 ? 'text-emerald-600' : 'text-rose-500'}>
                          {book.available_quantity}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => startEditBook(book)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 hover:text-blue-700 rounded-lg transition-all"
                            title="Edit Book Details"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteBook(book.book_id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition-all"
                            title="Delete Book"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* --- VIEW 3: Borrow Requests Approvals --- */}
        {activeTab === 'requests' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Incoming Borrowing Requests</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Approve or reject students requests to borrow textbooks (Max 15-day restriction applied)</p>
              </div>
              <span className="text-xs font-bold bg-white px-3 py-1 border rounded-lg">
                {requests.filter(r => r.status === 'pending').length} Pending
              </span>
            </div>

            {requests.filter(r => r.status === 'pending').length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <Check className="w-10 h-10 text-emerald-500 bg-emerald-50 p-2 rounded-full mx-auto mb-3" />
                <p className="text-xs font-semibold text-slate-700">All requests processed! No pending items.</p>
              </div>
            ) : (
              <>
              <div className="md:hidden divide-y divide-slate-100">
                {requests.filter(r => r.status === 'pending').map((reqItem) => (
                  <div key={reqItem.request_id} className="p-4 space-y-2.5 text-xs">
                    <div>
                      <span className="font-bold text-slate-900 block">{reqItem.book_title}</span>
                      <span className="text-[11px] text-slate-500">
                        {reqItem.requester_role === 'staff' ? reqItem.staff_name : reqItem.student_name} (
                        {reqItem.requester_role === 'staff' ? reqItem.staff_email : reqItem.student_register})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span>Requested: <strong className="text-slate-700">{reqItem.request_date}</strong></span>
                      <span>Period: <strong className="text-blue-600">{reqItem.borrow_date} → {reqItem.return_date}</strong></span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => handleApproveRequest(reqItem.request_id)}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => {
                          setRejectionRequest(reqItem);
                          setRemark('');
                          setError('');
                        }}
                        className="flex-1 bg-rose-500 hover:bg-rose-600 text-white font-semibold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                      <th className="p-4">REQUESTED BY</th>
                      <th className="p-4">BOOK TITLE</th>
                      <th className="p-4">REQUEST DATE</th>
                      <th className="p-4">PROPOSED BORROW DATE</th>
                      <th className="p-4">PROPOSED RETURN DATE</th>
                      <th className="p-4 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requests.filter(r => r.status === 'pending').map((reqItem) => (
                      <tr key={reqItem.request_id} className="hover:bg-slate-50/30">
                        <td className="p-4">
                          <span className="font-bold text-slate-800 block text-xs">
                            {reqItem.requester_role === 'staff' ? reqItem.staff_name : reqItem.student_name}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {reqItem.requester_role === 'staff' ? reqItem.staff_email : reqItem.student_register}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-slate-900">{reqItem.book_title}</td>
                        <td className="p-4 text-slate-500">{reqItem.request_date}</td>
                        <td className="p-4 text-blue-600 font-bold">{reqItem.borrow_date}</td>
                        <td className="p-4 text-blue-600 font-bold">{reqItem.return_date}</td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-2.5">
                            <button
                              onClick={() => handleApproveRequest(reqItem.request_id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-1.5 px-3 rounded-lg text-[11px] transition-all flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setRejectionRequest(reqItem);
                                setRemark('');
                                setError('');
                              }}
                              className="bg-rose-500 hover:bg-rose-600 text-white font-semibold py-1.5 px-3 rounded-lg text-[11px] transition-all flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}

        {/* --- VIEW 4: Active Loans & Borrowing History --- */}
        {activeTab === 'loans' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50">
              <h3 className="font-bold text-slate-900 text-sm">Issued Loans & Borrow History</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Review active loans, returned inventory, calculate overdue fines, and process physical returns.</p>
            </div>

            {loans.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <History className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                <p className="text-xs font-medium">No borrowing records registered yet.</p>
              </div>
            ) : (
              <>
              <div className="md:hidden divide-y divide-slate-100">
                {loans.map((loan) => (
                  <div key={loan.borrow_id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 block">{loan.book_title}</span>
                        <span className="text-[11px] text-slate-500">
                          {loan.requester_role === 'staff' ? loan.staff_name : loan.student_name} •{' '}
                          {loan.requester_role === 'staff' ? loan.staff_email : loan.student_register}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase shrink-0 ${
                        loan.status === 'borrowed' ? 'bg-blue-100 text-blue-800' :
                        loan.status === 'returned' ? 'bg-slate-100 text-slate-700' :
                        loan.status === 'lost_receipt_submitted' || loan.status === 'damaged_receipt_submitted' ? 'bg-amber-100 text-amber-800' :
                        'bg-rose-100 text-rose-800'
                      }`}>
                        {loan.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span>Borrowed: <strong className="text-slate-700">{loan.borrow_date}</strong></span>
                      <span>Due: <strong className="text-slate-700">{loan.due_date}</strong></span>
                      {loan.returned_date && <span>Returned: <strong className="text-slate-700">{loan.returned_date}</strong></span>}
                    </div>
                    {loan.status === 'borrowed' || loan.status === 'overdue' ? (
                      <button
                        onClick={() => handleProcessReturn(loan.borrow_id)}
                        className="w-full bg-slate-900 hover:bg-rose-600 text-white font-bold py-2 px-3 rounded-lg text-xs transition-all"
                      >
                        Mark Returned
                      </button>
                    ) : loan.status === 'lost_receipt_submitted' || loan.status === 'damaged_receipt_submitted' ? (
                      <button
                        onClick={() => handleProcessReturn(loan.borrow_id)}
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded-lg text-xs transition-all"
                      >
                        Verify & Finalize
                      </button>
                    ) : loan.status === 'returned' ? (
                      <span className="block text-[11px] text-slate-400 italic">Fine paid: ₹{loan.fine}</span>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                      <th className="p-4">LOAN DETAILS</th>
                      <th className="p-4">BORROWER</th>
                      <th className="p-4">BOOK TITLE</th>
                      <th className="p-4">BORROWED</th>
                      <th className="p-4">DUE DATE</th>
                      <th className="p-4">RETURNED ON</th>
                      <th className="p-4 text-center">STATUS</th>
                      <th className="p-4 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loans.map((loan) => (
                      <tr key={loan.borrow_id} className="hover:bg-slate-50/30">
                        <td className="p-4 font-mono text-[10px] text-slate-400">{loan.borrow_id}</td>
                        <td className="p-4">
                          <span className="font-bold text-slate-800 block text-xs">
                            {loan.requester_role === 'staff' ? loan.staff_name : loan.student_name}
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold">
                            {loan.requester_role === 'staff' ? loan.staff_email : loan.student_register}
                          </span>
                        </td>
                        <td className="p-4 font-medium text-slate-900 max-w-xs truncate">{loan.book_title}</td>
                        <td className="p-4 text-slate-500 font-semibold">{loan.borrow_date}</td>
                        <td className="p-4 text-slate-700 font-bold">{loan.due_date}</td>
                        <td className="p-4 text-slate-500 font-semibold">{loan.returned_date || 'N/A'}</td>
                        <td className="p-4 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                            loan.status === 'borrowed' ? 'bg-blue-100 text-blue-800' :
                            loan.status === 'returned' ? 'bg-slate-100 text-slate-700' :
                            loan.status === 'lost_receipt_submitted' || loan.status === 'damaged_receipt_submitted' ? 'bg-amber-100 text-amber-800' :
                            'bg-rose-100 text-rose-800'
                          }`}>
                            {loan.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          {loan.status === 'borrowed' || loan.status === 'overdue' ? (
                            <button
                              onClick={() => handleProcessReturn(loan.borrow_id)}
                              className="bg-slate-900 hover:bg-rose-600 text-white font-bold py-1 px-2.5 rounded-lg text-[10px] transition-all"
                            >
                              Mark Returned
                            </button>
                          ) : loan.status === 'lost_receipt_submitted' || loan.status === 'damaged_receipt_submitted' ? (
                            <button
                              onClick={() => handleProcessReturn(loan.borrow_id)}
                              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2.5 rounded-lg text-[10px] transition-all"
                              title={
                                loan.payment_method === 'salary_deduction' ? 'Salary deduction requested - click to finalize'
                                : loan.payment_method === 'sem_fees' ? 'Added to semester fees - click to finalize'
                                : loan.receipt_reference ? 'Receipt photo uploaded - click to view'
                                : 'Click to finalize'
                              }
                            >
                              Verify & Finalize
                            </button>
                          ) : loan.status === 'returned' ? (
                            <span className="text-[10px] text-slate-400 font-medium italic">Fine paid: ₹{loan.fine}</span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium italic">See Lost/Damaged tab</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}

        {/* --- VIEW: Lost/Damaged Reports --- */}
        {activeTab === 'lost' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50">
              <h3 className="font-bold text-slate-900 text-sm">Lost / Damaged Book Reports</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Review reports submitted by students and staff, then set the fine amount to notify them.</p>
            </div>

            {loans.filter((l: any) => ['lost_pending_admin', 'damaged_pending_admin', 'lost_resolved', 'damaged_resolved', 'lost_receipt_submitted', 'damaged_receipt_submitted'].includes(l.status)).length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <AlertTriangle className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                <p className="text-xs font-medium">No lost or damaged book reports on file.</p>
              </div>
            ) : (
              <>
              <div className="md:hidden divide-y divide-slate-100">
                {loans
                  .filter((l: any) => ['lost_pending_admin', 'damaged_pending_admin', 'lost_resolved', 'damaged_resolved', 'lost_receipt_submitted', 'damaged_receipt_submitted'].includes(l.status))
                  .map((loan: any) => (
                    <div key={loan.borrow_id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block">{loan.book_title}</span>
                          <span className="text-[11px] text-slate-500">
                            {loan.requester_role === 'student' ? loan.student_name : loan.staff_name} ({loan.requester_role})
                          </span>
                        </div>
                        <span className="px-2 py-0.5 bg-rose-50 text-rose-700 text-[10px] rounded-md font-bold uppercase shrink-0">
                          {loan.status.includes('damaged') ? 'Damaged' : 'Lost'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">{loan.lost_or_damaged_reason || '—'}</p>
                      {loan.status === 'lost_pending_admin' || loan.status === 'damaged_pending_admin' ? (
                        <button
                          onClick={() => {
                            setResolveItem(loan);
                            setSettlementAmount(0);
                            setSettlementMessage("We're sorry for the inconvenience caused.");
                            setError('');
                            setSuccess('');
                          }}
                          className="w-full bg-slate-900 hover:bg-blue-600 text-white font-bold py-2 px-3 rounded-lg text-xs"
                        >
                          Set Fine
                        </button>
                      ) : loan.status === 'lost_resolved' || loan.status === 'damaged_resolved' ? (
                        <span className="block text-[11px] text-slate-400 italic">Fine: ₹{loan.settlement_amount} — awaiting payment receipt</span>
                      ) : (
                        <button
                          onClick={() => handleProcessReturn(loan.borrow_id)}
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded-lg text-xs"
                        >
                          Verify & Finalize Return
                        </button>
                      )}
                    </div>
                  ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                      <th className="p-4">REPORTED BY</th>
                      <th className="p-4">BOOK TITLE</th>
                      <th className="p-4">TYPE</th>
                      <th className="p-4">REASON</th>
                      <th className="p-4 text-center">STATUS</th>
                      <th className="p-4 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loans
                      .filter((l: any) => ['lost_pending_admin', 'damaged_pending_admin', 'lost_resolved', 'damaged_resolved', 'lost_receipt_submitted', 'damaged_receipt_submitted'].includes(l.status))
                      .map((loan: any) => (
                        <tr key={loan.borrow_id} className="hover:bg-slate-50/50">
                          <td className="p-4">
                            <span className="font-bold text-slate-800 block text-xs">
                              {loan.requester_role === 'student' ? loan.student_name : loan.staff_name}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium uppercase">{loan.requester_role}</span>
                          </td>
                          <td className="p-4 font-semibold text-slate-900 max-w-xs truncate">{loan.book_title}</td>
                          <td className="p-4">
                            <span className="px-2 py-0.5 bg-rose-50 text-rose-700 text-[10px] rounded-md font-bold uppercase">
                              {loan.status.includes('damaged') ? 'Damaged' : 'Lost'}
                            </span>
                          </td>
                          <td className="p-4 text-slate-500 max-w-[200px] truncate" title={loan.lost_or_damaged_reason}>
                            {loan.lost_or_damaged_reason || '—'}
                          </td>
                          <td className="p-4 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                              loan.status.includes('receipt_submitted') ? 'bg-blue-100 text-blue-800' :
                              loan.status.includes('resolved') ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {loan.status.includes('receipt_submitted') ? 'Receipt Submitted' : loan.status.includes('resolved') ? 'Fee Set — Awaiting Payment' : 'Pending Review'}
                            </span>
                          </td>
                          <td className="p-4 text-right">
                            {loan.status === 'lost_pending_admin' || loan.status === 'damaged_pending_admin' ? (
                              <button
                                onClick={() => {
                                  setResolveItem(loan);
                                  setSettlementAmount(0);
                                  setSettlementMessage('We\'re sorry for the inconvenience caused.');
                                  setError('');
                                  setSuccess('');
                                }}
                                className="bg-slate-900 hover:bg-blue-600 text-white font-bold py-1 px-2.5 rounded-lg text-[10px] transition-all"
                              >
                                Set Fine
                              </button>
                            ) : loan.status === 'lost_resolved' || loan.status === 'damaged_resolved' ? (
                              <span className="text-[10px] text-slate-400 font-medium italic">Fine: ₹{loan.settlement_amount} — awaiting payment receipt</span>
                            ) : (
                                <div className="flex flex-col items-end gap-1">
                                {loan.payment_method === 'salary_deduction' ? (
                                  <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded">Salary Deduction Requested</span>
                                ) : loan.payment_method === 'sem_fees' ? (
                                  <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded">Added to Semester Fees</span>
                                ) : loan.receipt_reference && (loan.receipt_reference.startsWith('data:image') || loan.receipt_reference.startsWith('http') || loan.receipt_reference.startsWith('/uploads/')) ? (
                                  <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-200 cursor-pointer" title="Click to view receipt photo"
                                    onClick={() => window.open(loan.receipt_reference, '_blank', 'noopener,noreferrer')}>
                                    <img src={loan.receipt_reference} alt="Receipt" className="w-full h-full object-cover" />
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-slate-500 font-medium">
                                    Receipt: <span className="font-bold text-slate-700">{loan.receipt_reference ? 'Uploaded' : '—'}</span>
                                  </span>
                                )}
                                <button
                                  onClick={() => handleProcessReturn(loan.borrow_id)}
                                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2.5 rounded-lg text-[10px] transition-all"
                                >
                                  Verify & Finalize Return
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}

        {/* --- VIEW 5: College Students & Staff Directory --- */}
        {activeTab === 'students' && (
          <UsersPanel students={students} staffList={staffList} />
        )}

        {/* --- VIEW 6: Logs Feed (Administrative Audit & Email Outbox) --- */}
        {activeTab === 'logs' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Activity Logs */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                <h3 className="font-bold text-slate-900 text-sm">System Audit Trails</h3>
                <span className="text-[10px] text-slate-400 font-bold bg-white border px-2 py-0.5 rounded-md font-mono">
                  {reports.activityLogs?.length || 0} LOGS
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
                {reports.activityLogs?.map((log: any) => (
                  <div key={log.log_id} className="p-4 hover:bg-slate-50/30 flex gap-3 text-xs">
                    <div className="p-2 bg-blue-50 text-blue-600 h-8 rounded-lg shrink-0">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-bold text-slate-900">{log.action}</span>
                        <span className="text-[9px] text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-500 text-[11px] leading-relaxed">{log.details}</p>
                      <span className="text-[9px] text-blue-600 bg-blue-50 px-1.5 py-0.2 rounded mt-1 inline-block font-bold">Admin: {log.admin_username}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Email Notifications Outbox */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                <h3 className="font-bold text-slate-900 text-sm">Mail Dispatch Server Log</h3>
                <span className="text-[10px] text-slate-400 font-bold bg-white border px-2 py-0.5 rounded-md font-mono">
                  {reports.emailLogs?.length || 0} DISPATCHED
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
                {reports.emailLogs?.map((log: any) => (
                  <div key={log.log_id} className="p-4 hover:bg-slate-50/30">
                    <div className="flex justify-between text-[10px] text-slate-400 mb-1.5">
                      <span className="font-bold text-blue-600 uppercase tracking-wide">{log.type.replace('_', ' ')}</span>
                      <span>{new Date(log.sent_date).toLocaleString()}</span>
                    </div>
                    <div className="text-[11px] text-slate-700 font-semibold mb-1">To: <span className="text-slate-900 font-bold">{log.to_email}</span></div>
                    <h4 className="font-bold text-slate-800 text-[11px] mb-1">Subject: {log.subject}</h4>
                    <pre className="text-[10px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-100 font-mono whitespace-pre-wrap leading-tight">
                      {log.body}
                    </pre>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

      </main>

      {/* --- Add/Edit Book Modal Form --- */}
      {showAddBook && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6 relative overflow-hidden max-h-[90vh] overflow-y-auto">
            
            <h3 className="font-bold text-slate-900 text-sm mb-1">{editingBook ? 'Edit Book Details' : 'Add Book to Catalog'}</h3>
            <p className="text-[11px] text-slate-500 mb-4">Input physical catalog parameters. QR codes and stock status are auto-generated.</p>

            <form onSubmit={handleSaveBook} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">BOOK TITLE *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Clean Architecture"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">AUTHOR *</label>
                  <input
                    type="text"
                    required
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="e.g. Robert C. Martin"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">PUBLISHER</label>
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    placeholder="e.g. Prentice Hall"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">CATEGORY *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {BOOK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">ISBN CODE *</label>
                  <input
                    type="text"
                    required
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    placeholder="e.g. 978-0132350884"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">SHELF NUMBER LOCATION *</label>
                  <input
                    type="text"
                    required
                    value={shelf}
                    onChange={(e) => setShelf(e.target.value)}
                    placeholder="e.g. CS-12"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">TOTAL QUANTITY IN STOCK *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">BOOK COVER URL (OPTIONAL)</label>
                  <input
                    type="url"
                    value={cover}
                    onChange={(e) => setCover(e.target.value)}
                    placeholder="https://example.com/cover.jpg"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Extras: Visual QR and Barcode rendering previews */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Librarian Visual previews</span>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-around gap-3 pt-1">
                  <div className="flex items-center gap-1.5 bg-white p-2 rounded-lg border border-slate-200 text-[10px] font-semibold text-slate-700">
                    <QrCode className="w-5 h-5 text-blue-600" />
                    <span>QR: {isbn || 'ISBN-SHELF'}</span>
                  </div>
                  <div className="flex-1 text-center bg-white border border-slate-200 p-2 rounded-lg barcode-visual text-[11px] text-slate-600">
                    ||| | |||| | ||| <span className="block text-[8px] font-mono mt-0.5">{isbn || '978-XXXXX'}</span>
                  </div>
                </div>
              </div>


              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddBook(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  Close Panel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-blue-600 hover:bg-slate-900 text-white font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  {editingBook ? 'Update details' : 'Save Book to Shelf'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- Reject Remark Modal --- */}
      {rejectionRequest && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full p-6 relative">
            
            <h3 className="font-bold text-slate-900 text-sm mb-1">Reject Borrowing Request</h3>
            <p className="text-[11px] text-slate-500 mb-4">Provide rejection remarks or details which will be emailed to the student.</p>

            <form onSubmit={handleRejectRequestSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">ADMIN REMARK / REASON</label>
                <textarea
                  required
                  rows={3}
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="e.g. Textbook in high demand by postgraduate final year groups. Please check alternative copies."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                />
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setRejectionRequest(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- Set Fine / Resolve Lost-Damaged Modal --- */}
      {resolveItem && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 relative overflow-hidden">
            <h3 className="font-bold text-slate-900 text-sm mb-1">Set Fine for {resolveItem.status?.includes('damaged') ? 'Damaged' : 'Lost'} Book</h3>
            <p className="text-[11px] text-slate-500 mb-4">This will email the requester with the fine amount and payment instructions, and mark the report resolved.</p>

            <div className="bg-slate-50 border border-slate-100 p-3 rounded-xl mb-4 space-y-1 text-[11px]">
              <div className="flex justify-between"><span className="text-slate-400">Reported By</span><span className="font-semibold text-slate-700">{resolveItem.requester_role === 'student' ? resolveItem.student_name : resolveItem.staff_name}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Book Title</span><span className="font-semibold text-slate-700">{resolveItem.book_title}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Reason Given</span><span className="font-semibold text-slate-700 text-right max-w-[220px]">{resolveItem.lost_or_damaged_reason}</span></div>
            </div>

            <form onSubmit={handleResolveLostDamaged} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Fine Amount (₹) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={settlementAmount}
                  onChange={(e) => setSettlementAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Message to Requester</label>
                <textarea
                  rows={2}
                  value={settlementMessage}
                  onChange={(e) => setSettlementMessage(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                />
              </div>

              <div className="p-2.5 bg-blue-50 text-blue-700 border border-blue-100 rounded-lg text-[10px] font-medium">
                Email preview: "Your fine is ₹{settlementAmount || '___'}. Please pay the amount at the College Fees Department and submit the payment receipt to the library."
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResolveItem(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resolveLoading}
                  className="flex-1 bg-blue-600 hover:bg-slate-900 text-white font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  {resolveLoading ? 'Saving...' : 'Send Fine & Resolve'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}