import React, { useState, useEffect } from 'react';
import { 
  Book, Search, Calendar, ClipboardCheck, History, LogOut, Clock, Filter, AlertCircle, BookOpen, AlertTriangle, Mail, RefreshCw, User, Tag, MapPin, BookMarked
} from 'lucide-react';
import { api, clearToken } from '../utils/api';
import { BOOK_CATEGORIES, MAX_BORROW_DAYS } from '../constants';
import { readImageFileAsDataUrl } from '../utils/fileHelpers';
import { Book as BookType, BorrowRequest, BorrowHistory } from '../types';

interface StudentDashboardProps {
  student: any;
  onLogout: () => void;
}

export default function StudentDashboard({ student, onLogout }: StudentDashboardProps) {
  const [activeTab, setActiveTab] = useState<'catalog' | 'my-books' | 'requests' | 'emails'>('catalog');
  const [books, setBooks] = useState<BookType[]>([]);
  const [requests, setRequests] = useState<BorrowRequest[]>([]);
  const [history, setHistory] = useState<BorrowHistory[]>([]);
  const [emails, setEmails] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [author, setAuthor] = useState('');
  const [availability, setAvailability] = useState('');

  // Request book state
  const [selectedBook, setSelectedBook] = useState<BookType | null>(null);
  const [borrowDate, setBorrowDate] = useState(new Date().toISOString().split('T')[0]);
  const [returnDate, setReturnDate] = useState(() => {
    const defaultReturn = new Date();
    defaultReturn.setDate(defaultReturn.getDate() + 10); // default to 10 days
    return defaultReturn.toISOString().split('T')[0];
  });
  const [requestLoading, setRequestLoading] = useState(false);

  // Load all content
  const loadData = async () => {
    setLoading(true);
    try {
      const [booksRes, requestsRes, historyRes, emailsRes] = await Promise.all([
        api.getBooks({ search, category, author, availability }),
        api.getRequests(),
        api.getHistory(),
        api.getMyEmails().catch(() => []),
      ]);

      setBooks(booksRes);
      setRequests(requestsRes);
      setHistory(historyRes);
      setEmails(emailsRes);
    } catch (err: any) {
      setError('Failed to refresh dashboards. Please check your connections.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, category, author, availability]);

  // Handle Borrow Submission
  const handleRequestBorrow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook) return;

    const bDate = new Date(borrowDate);
    const rDate = new Date(returnDate);
    const timeDiff = rDate.getTime() - bDate.getTime();
    const diffDays = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
      setError('The return date must fall after the borrowing start date.');
      return;
    }

    if (diffDays > MAX_BORROW_DAYS) {
      setError(`The college library restricts borrow lengths to a maximum of ${MAX_BORROW_DAYS} days.`);
      return;
    }

    setRequestLoading(true);
    setError('');
    setSuccess('');

    try {
      await api.submitRequest({
        book_id: selectedBook.book_id,
        borrow_date: borrowDate,
        return_date: returnDate
      });
      setSuccess(`Your request for "${selectedBook.book_title}" has been submitted successfully to Library Admin!`);
      setSelectedBook(null);
      loadData();
    } catch (err: any) {
      console.error('handleRequestBorrow error:', err);
      const msg = err?.message || (typeof err === 'string' ? err : JSON.stringify(err));
      setError(msg || 'Failed to submit request');
    } finally {
      setRequestLoading(false);
    }
  };

  // Student returns book request
  const handleReturnRequest = async (borrowId: string) => {
    if (!window.confirm('Do you confirm you have returned this physical book to the front desk? This will submit a return process to the database.')) return;
    try {
      const res = await api.returnBook(borrowId);
      setSuccess(`Return processed successfully! Overdue fine charged: ₹${res.fine}.`);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to request return');
    }
  };
  // Lost/Damaged report modal state
  const [lostReportItem, setLostReportItem] = useState<any>(null);
  const [reportType, setReportType] = useState<'lost' | 'damaged'>('lost');
  const [reportReason, setReportReason] = useState('');
  const [damageDescription, setDamageDescription] = useState('');
  const [reportLoading, setReportLoading] = useState(false);

  // Payment receipt submission modal state
  const [receiptItem, setReceiptItem] = useState<any>(null);
  const [receiptPhoto, setReceiptPhoto] = useState('');
  const [receiptPreview, setReceiptPreview] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'paid' | 'sem_fees'>('paid');
  const [receiptLoading, setReceiptLoading] = useState(false);

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptItem) return;
    if (paymentMethod === 'paid' && !receiptPhoto) {
      setError('Please upload a photo of your payment receipt.');
      return;
    }
    setReceiptLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.submitPaymentReceipt(receiptItem.borrow_id, receiptPhoto, paymentMethod);
      const msg = paymentMethod === 'paid'
        ? 'Payment receipt photo submitted. The library will verify and finalize your return shortly.'
        : 'Semester fees payment request submitted. The library will process it and finalize your return.';
      setSuccess(msg);
      setReceiptItem(null);
      setReceiptPhoto('');
      setReceiptPreview('');
      setPaymentMethod('paid');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to submit payment receipt');
    } finally {
      setReceiptLoading(false);
    }
  };

  const handleSubmitLostDamagedReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lostReportItem) return;
    if (!reportReason.trim()) {
      setError('Please provide a reason.');
      return;
    }
    setReportLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.reportLostDamaged({
        borrow_id: lostReportItem.borrow_id,
        report_type: reportType,
        reason: reportReason,
        damage_description: reportType === 'damaged' ? damageDescription : undefined
      });
      setSuccess('Your report has been submitted. The library will review it and contact you with the fine amount.');
      setLostReportItem(null);
      setReportReason('');
      setDamageDescription('');
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to submit report');
    } finally {
      setReportLoading(false);
    }
  };

  // List subject categories for the college catalog
  const categories = BOOK_CATEGORIES;

  // Helper to count remaining days
  const getRemainingDaysText = (dueDateStr: string, itemStatus: string) => {
    if (itemStatus === 'returned') return { text: 'Returned', class: 'bg-slate-100 text-slate-700' };
    
    const today = new Date();
    today.setHours(0,0,0,0);
    const due = new Date(dueDateStr);
    due.setHours(0,0,0,0);

    const diff = due.getTime() - today.getTime();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

    if (days < 0) {
      return { text: `Overdue by ${Math.abs(days)} day(s)`, class: 'bg-rose-100 text-rose-800 font-bold border border-rose-200' };
    } else if (days === 0) {
      return { text: 'Due Today', class: 'bg-amber-100 text-amber-800 font-bold' };
    } else {
      return { text: `${days} day(s) left`, class: 'bg-emerald-50 text-emerald-700 border border-emerald-100' };
    }
  };

  return (
    <div className="flex-1 bg-slate-50 flex flex-col" id="student-dashboard">
      
      {/* Header Bar */}
      <header className="bg-white border-b border-slate-200 text-slate-800 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-xl">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-base block text-slate-900">CAMPUS LIBRARY</span>
              <p className="text-[10px] text-blue-600 tracking-widest font-semibold uppercase">Student Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-3 border-r border-slate-200 pr-4">
              <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-slate-700">
                {(student.name || 'ST').split(' ').map((word: string) => word[0]).slice(0, 2).join('').toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-semibold leading-tight text-slate-800">{student.name}</p>
                <span className="text-[10px] text-slate-400 font-medium">{student.register_number} • {student.department}</span>
              </div>
            </div>

            <button
              onClick={() => {
                clearToken();
                onLogout();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-100/50 font-semibold border border-rose-200 hover:border-rose-300 rounded-xl transition-all bg-rose-50/50"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        
        {/* Sidebar Panel */}
        <div className="lg:col-span-3 space-y-6">
          
          {/* Student profile Card */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full -mr-6 -mt-6" />
            
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full border-2 border-blue-100 relative shadow-inner mb-3 bg-slate-100 flex items-center justify-center text-sm font-bold text-slate-700">
                {(student.name || 'ST').split(' ').map((word: string) => word[0]).slice(0, 2).join('').toUpperCase()}
              </div>
              <h3 className="font-bold text-slate-900 text-sm leading-tight">{student.name}</h3>
              <p className="text-[11px] text-blue-600 font-bold mt-0.5 tracking-wider uppercase">{student.register_number}</p>
              
              <div className="w-full border-t border-slate-100 my-4 pt-4 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Department</span>
                  <span className="font-medium text-slate-700">{student.department}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Academic Year</span>
                  <span className="font-medium text-slate-700">{student.year}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Email Address</span>
                  <span className="font-medium text-slate-700 break-all text-right max-w-[160px]">{student.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Phone Contact</span>
                  <span className="font-medium text-slate-700">{student.phone || 'N/A'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Stats Summary */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <h4 className="text-[11px] tracking-wider text-slate-400 font-bold uppercase">Borrow Status Summary</h4>
            
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="block text-xl font-black text-slate-900">{history.filter(h => h.status === 'borrowed').length}</span>
                <span className="text-[10px] text-slate-500 font-medium">On Loan</span>
              </div>
              <div className="grid grid-rows-2 gap-1.5">
                <div className="bg-amber-50 text-amber-900 p-1.5 rounded-lg border border-amber-100 flex items-center justify-between px-3 text-[10px] font-bold">
                  <span>Overdue</span>
                  <span>{history.filter(h => h.status === 'overdue').length}</span>
                </div>
                <div className="bg-blue-50 text-blue-900 p-1.5 rounded-lg border border-blue-100 flex items-center justify-between px-3 text-[10px] font-bold">
                  <span>Pending</span>
                  <span>{requests.filter(r => r.status === 'pending').length}</span>
                </div>
              </div>
            </div>
          </div>

          {/* System status trigger for reminders */}
          <div className="bg-slate-900 text-slate-200 rounded-2xl p-4 shadow-inner">
            <h4 className="text-xs font-bold text-white flex items-center gap-2 mb-1.5">
              <AlertTriangle className="w-4 h-4 text-blue-400" />
              Check Deadlines?
            </h4>
            <p className="text-[10px] text-slate-400 leading-relaxed mb-3">
              College scans occur daily. You can manually check outstanding dates below to update your borrow statuses.
            </p>
            <button
              onClick={async () => {
                setLoading(true);
                try {
                  const res = await api.triggerReminders();
                  setSuccess(`Audit complete! Checked loan files. Mail triggers: ${res.remindersSent}, marked overdue: ${res.overdueMarked}`);
                  loadData();
                } catch (e) {
                  setError('Failed to trigger scan.');
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-1.5 text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Verify Overdue/Mails
            </button>
          </div>

        </div>

        {/* Dashboard Content Panel */}
        <div className="lg:col-span-9 space-y-6">
          
          {/* Navigation Bar */}
          <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm flex overflow-x-auto no-scrollbar gap-1" id="student-tab-bar">
            <button
              onClick={() => setActiveTab('catalog')}
              className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'catalog'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <Book className="w-4 h-4 shrink-0" />
              Browse Catalog
            </button>
            <button
              onClick={() => setActiveTab('my-books')}
              className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'my-books'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              My Active Borrowings
            </button>
            <button
              onClick={() => setActiveTab('requests')}
              className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'requests'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              Request Tracker
            </button>
            <button
              onClick={() => setActiveTab('emails')}
              className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'emails'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" />
              Email Alerts ({emails.length})
            </button>
          </div>

          {/* Feedback Messages */}
          {error && (
            <div className="p-3 bg-rose-50 text-rose-700 border border-rose-100 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span className="font-medium">{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-xl text-xs flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="font-medium">{success}</span>
            </div>
          )}

          {/* --- VIEW 1: Catalog View --- */}
          {activeTab === 'catalog' && (
            <div className="space-y-6">
              
              {/* Live Search and filters */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">

                <div className="relative">
                  <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by book title, author, or publisher..."
                    className="w-full pl-10 pr-4 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">CATEGORY</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="">All Categories</option>
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">AVAILABILITY</label>
                    <select
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="">All Stock Types</option>
                      <option value="available">Available Books</option>
                      <option value="out_of_stock">Out of Stock</option>
                    </select>
                  </div>

                  <div className="flex items-end">
                    <button
                      onClick={() => {
                        setSearch('');
                        setCategory('');
                        setAuthor('');
                        setAvailability('');
                      }}
                      className="w-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold py-2 text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                    >
                      <Filter className="w-3.5 h-3.5" />
                      Clear Filters
                    </button>
                  </div>
                </div>
              </div>

              {/* Book Catalog List */}
              {loading ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-slate-200">
                  <div className="animate-spin w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full mx-auto" />
                  <p className="text-xs text-slate-500 mt-2">Loading library catalog...</p>
                </div>
              ) : books.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-slate-200">
                  <p className="text-xs text-slate-500 font-medium">No textbooks match your search query.</p>
                </div>
              ) : (
                <>
                  {/* Mobile Book Catalog Cards */}
                  <div className="md:hidden space-y-3">
                    {books.map((book) => {
                      const isAvailable = book.available_quantity > 0;
                      return (
                        <div key={book.book_id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="font-bold text-slate-900">{book.book_title}</h4>
                              <p className="text-[11px] text-slate-500">{book.author}</p>
                            </div>
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] rounded-md font-medium shrink-0">{book.category}</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                            <span>Shelf: <strong className="text-blue-600">{book.shelf_number || '—'}</strong></span>
                            <span className="font-mono text-slate-500">{book.ISBN || 'No ISBN'}</span>
                            <span className={isAvailable ? 'px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full' : 'px-2 py-0.5 bg-slate-100 text-slate-500 text-[10px] font-bold rounded-full'}>
                              {isAvailable ? `${book.available_quantity} available` : 'Unavailable'}
                            </span>
                          </div>
                          {isAvailable ? (
                            <button
                              onClick={() => {
                                setSelectedBook(book);
                                setError('');
                                setSuccess('');
                              }}
                              className="w-full bg-blue-600 hover:bg-slate-900 text-white font-semibold py-2 px-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              Request Book
                            </button>
                          ) : (
                            <button disabled className="w-full bg-slate-200 text-slate-400 font-semibold py-2 px-3 rounded-xl text-xs cursor-not-allowed">
                              Unavailable
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Book Catalog Table */}
                  <div className="hidden md:block overflow-x-auto bg-white rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px] font-bold">
                          <th className="p-4">BOOK TITLE</th>
                          <th className="p-4">AUTHOR</th>
                          <th className="p-4">CATEGORY</th>
                          <th className="p-4">SHELF</th>
                          <th className="p-4">ISBN</th>
                          <th className="p-4">AVAILABILITY</th>
                        <th className="p-4 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {books.map((book) => {
                        const isAvailable = book.available_quantity > 0;
                        return (
                          <tr key={book.book_id} className="hover:bg-slate-50/50">
                            <td className="p-4 font-bold text-slate-900 max-w-xs truncate">{book.book_title}</td>
                            <td className="p-4 text-slate-600 font-semibold">{book.author}</td>
                            <td className="p-4">
                              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] rounded-md font-medium">{book.category}</span>
                            </td>
                            <td className="p-4 font-bold text-blue-600">{book.shelf_number}</td>
                            <td className="p-4 font-mono text-slate-500">{book.ISBN}</td>
                            <td className="p-4">
                              <span className={
                                isAvailable
                                  ? 'px-2 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full'
                                  : 'px-2 py-1 bg-slate-100 text-slate-500 text-[10px] font-bold rounded-full'
                              }>
                                {isAvailable ? `Available: ${book.available_quantity} copies` : 'Currently Unavailable'}
                              </span>
                            </td>
                            <td className="p-4 text-right">
                              {isAvailable ? (
                                <button
                                  onClick={() => {
                                    setSelectedBook(book);
                                    setError('');
                                    setSuccess('');
                                  }}
                                  className="bg-blue-600 hover:bg-slate-900 text-white font-semibold py-1.5 px-3 rounded-xl text-[10px] transition-all inline-flex items-center justify-center gap-1"
                                >
                                  <Calendar className="w-3.5 h-3.5" />
                                  Request
                                </button>
                              ) : (
                                <button
                                  disabled
                                  className="bg-slate-200 text-slate-400 font-semibold py-1.5 px-3 rounded-xl text-[10px] cursor-not-allowed"
                                >
                                  Unavailable
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

            </div>
          )}

          {/* --- VIEW 2: Student Borrowings --- */}
          {activeTab === 'my-books' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Active Book Loans</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Physical library books currently in your possession</p>
                </div>
                <span className="text-xs font-bold text-slate-700 bg-white border px-3 py-1 rounded-lg">
                  {history.filter(h => h.status !== 'returned').length} Active
                </span>
              </div>
              

              {loading ? (
                <div className="p-8 text-center">
                  <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full mx-auto" />
                </div>
              ) : history.filter(h => h.status !== 'returned').length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <BookMarked className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                  <p className="text-xs font-medium">You have no active borrowings on file.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {history.filter(h => h.status !== 'returned').map((item) => {
                    const statusConfig = getRemainingDaysText(item.due_date, item.status);
                    return (
                      <div key={item.borrow_id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <span className="text-[9px] font-mono tracking-widest bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md uppercase font-semibold">BORROW_ID: {item.borrow_id}</span>
                          <h4 className="font-bold text-slate-900 text-sm mt-1">{item.book_title}</h4>
                          
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                            <span>Borrowed: <strong className="text-slate-700 font-semibold">{item.borrow_date}</strong></span>
                            <span>Due Return: <strong className="text-slate-700 font-semibold">{item.due_date}</strong></span>
                            {item.status === 'borrowed' || item.status === 'overdue' ? (
                              item.fine > 0 && <span className="text-rose-600 font-bold">Fine Accrued: ₹{item.fine}</span>
                            ) : (item.status === 'lost_resolved' || item.status === 'damaged_resolved') ? (
                              <span className="text-rose-600 font-bold">Amount to Pay: ₹{item.settlement_amount ?? 0}</span>
                            ) : null}
                          </div>
                          {(item.status === 'lost_resolved' || item.status === 'damaged_resolved') && item.settlement_apology_message && (
                            <p className="text-[10px] text-slate-500 italic pt-1 max-w-md">{item.settlement_apology_message}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
                          <span className={`px-3 py-1 rounded-full text-[10px] font-semibold ${
                            item.status === 'borrowed' || item.status === 'overdue'
                              ? statusConfig.class
                              : item.status === 'lost_receipt_submitted' || item.status === 'damaged_receipt_submitted'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {item.status === 'borrowed' || item.status === 'overdue' ? statusConfig.text : item.status.replace(/_/g, ' ')}
                          </span>

                          {item.status === 'borrowed' || item.status === 'overdue' ? (
                            <>
                              <button
                                onClick={() => handleReturnRequest(item.borrow_id)}
                                className="bg-slate-900 hover:bg-rose-600 text-white font-semibold px-4 py-1.5 text-xs rounded-xl transition-all"
                              >
                                Return Book
                              </button>
                              <button
                                onClick={() => {
                                  setLostReportItem(item);
                                  setReportType('lost');
                                  setReportReason('');
                                  setDamageDescription('');
                                  setError('');
                                  setSuccess('');
                                }}
                                className="bg-white border border-rose-300 hover:bg-rose-50 text-rose-600 font-semibold px-4 py-1.5 text-xs rounded-xl transition-all"
                              >
                                Report Lost/Damaged
                              </button>
                            </>
                          ) : item.status === 'lost_pending_admin' || item.status === 'damaged_pending_admin' ? (
                            <span className="text-[11px] text-slate-400 font-medium italic">Awaiting library review</span>
                          ) : item.status === 'lost_resolved' || item.status === 'damaged_resolved' ? (
                            <button
                              onClick={() => {
                                setReceiptItem(item);
                                setReceiptPhoto('');
                                setReceiptPreview('');
                                setPaymentMethod('paid');
                                setError('');
                                setSuccess('');
                              }}
                              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-1.5 text-xs rounded-xl transition-all"
                            >
                              Submit Payment Receipt
                            </button>
                          ) : (
                            <span className="text-[11px] text-amber-600 font-medium italic">Awaiting library verification</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* --- VIEW 3: Request History --- */}
          {activeTab === 'requests' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50">
                <h3 className="font-bold text-slate-900 text-sm">Borrow Request Tracker</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Check status of pending, approved, and rejected physical book approvals</p>
              </div>

              {loading ? (
                <div className="p-8 text-center">
                  <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full mx-auto" />
                </div>
              ) : requests.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <History className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                  <p className="text-xs font-medium">No borrow requests submitted yet.</p>
                </div>
              ) : (
                <>
                  {/* Mobile Request Tracker Cards */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {requests.map((item) => (
                      <div key={item.request_id} className="p-4 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-slate-900">{item.book_title}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                            item.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                            item.status === 'approved' ? 'bg-emerald-100 text-emerald-800' :
                            'bg-rose-100 text-rose-800'
                          }`}>
                            {item.status}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span>Submitted: <strong className="text-slate-700">{item.request_date}</strong></span>
                          <span>Range: <strong className="text-slate-700">{item.borrow_date} → {item.return_date}</strong></span>
                        </div>
                        <p className="text-[11px] text-slate-500">Remark: {item.admin_remark || 'Waiting review...'}</p>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Request Tracker Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px] font-bold">
                          <th className="p-4">BOOK TITLE</th>
                          <th className="p-4">SUBMIT DATE</th>
                        <th className="p-4">REQUESTED RANGE</th>
                        <th className="p-4">STATUS</th>
                        <th className="p-4">REMARK</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {requests.map((item) => (
                        <tr key={item.request_id} className="hover:bg-slate-50/50">
                          <td className="p-4 font-bold text-slate-900 max-w-xs truncate">{item.book_title}</td>
                          <td className="p-4 text-slate-500 font-medium">{item.request_date}</td>
                          <td className="p-4 text-slate-700 font-semibold">{item.borrow_date} to {item.return_date}</td>
                          <td className="p-4">
                            <span className={`px-2 py-1 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                              item.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                              item.status === 'approved' ? 'bg-emerald-100 text-emerald-800' :
                              'bg-rose-100 text-rose-800'
                            }`}>
                              {item.status}
                            </span>
                          </td>
                          <td className="p-4 text-slate-500 max-w-[160px] truncate">{item.admin_remark || 'Waiting review...'}</td>
                        </tr>
                      ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* --- VIEW 4: Emails Outbox --- */}
          {activeTab === 'emails' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">My Mail Notifications Log</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Emails dispatched to your address by the automated system</p>
                </div>
                <span className="text-[10px] text-slate-400 bg-white border border-slate-200 px-2 py-1 rounded-md font-mono">
                  {emails.length} SENT
                </span>
              </div>

              {emails.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <Mail className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                  <p className="text-xs font-medium">No email notifications received on file.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
                  {emails.map((log) => (
                    <div key={log.log_id} className="p-4 hover:bg-slate-50/30">
                      <div className="flex justify-between text-[10px] text-slate-400 mb-1.5">
                        <span className="font-bold uppercase tracking-wide text-blue-600">{log.type.replace('_', ' ')}</span>
                        <span>{new Date(log.sent_date).toLocaleString()}</span>
                      </div>
                      <h4 className="font-bold text-slate-800 text-xs mb-1">Subject: {log.subject}</h4>
                      <pre className="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 font-sans whitespace-pre-wrap leading-relaxed">
                        {log.body}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </main>

      {/* --- Request Book Modal Dialog --- */}
      {selectedBook && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-5 sm:p-6 relative max-h-[90vh] overflow-y-auto">
            
            <h3 className="font-bold text-slate-900 text-sm mb-1">Schedule Book Borrowing</h3>
            <p className="text-[11px] text-slate-500 mb-4">You are requesting online checkout for the following college textbook</p>

              <div className="bg-slate-50 border border-slate-100 p-3 rounded-xl mb-4 flex gap-3">
              <div>

                <h4 className="font-bold text-xs text-slate-900 leading-tight">{selectedBook.book_title}</h4>
                <p className="text-[10px] text-slate-500 mt-0.5">by {selectedBook.author}</p>
                <span className="inline-block mt-1 text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">Shelf: {selectedBook.shelf_number}</span>
              </div>
            </div>

            <form onSubmit={handleRequestBorrow} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">BORROW DATE</label>
                <input
                  type="date"
                  required
                  value={borrowDate}
                  onChange={(e) => setBorrowDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">RETURN DATE (Max 15 days)</label>
                <input
                  type="date"
                  required
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Borrow duration calculation */}
              {borrowDate && returnDate && (() => {
                const b = new Date(borrowDate);
                const r = new Date(returnDate);
                const days = Math.ceil((r.getTime() - b.getTime()) / (1000 * 60 * 60 * 24));
                if (days > 15) {
                  return (
                    <div className="p-2.5 bg-rose-50 text-rose-700 border border-rose-100 rounded-lg text-[10px] font-semibold flex items-center gap-1.5">
                      <AlertCircle className="w-4.5 h-4.5 text-rose-500" />
                      <span>The duration selected is {days} days, exceeding the 15-day limit.</span>
                    </div>
                  );
                } else if (days > 0) {
                  return (
                    <div className="p-2.5 bg-blue-50 text-blue-700 border border-blue-100 rounded-lg text-[10px] font-semibold">
                      Borrowing duration: <strong className="text-blue-900">{days} days</strong> (fully compliant)
                    </div>
                  );
                }
                return null;
              })()}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedBook(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={requestLoading}
                  className="flex-1 bg-blue-600 hover:bg-slate-900 text-white font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  {requestLoading ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- Report Lost/Damaged Book Modal --- */}
      {lostReportItem && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-5 sm:p-6 relative max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-slate-900 text-sm mb-1">Report Lost or Damaged Book</h3>
            <p className="text-[11px] text-slate-500 mb-4">This report will be sent to the library admin for review.</p>

            <div className="bg-slate-50 border border-slate-100 p-3 rounded-xl mb-4 space-y-1 text-[11px]">
              <div className="flex justify-between"><span className="text-slate-400">Name</span><span className="font-semibold text-slate-700">{student.name}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Student ID</span><span className="font-semibold text-slate-700">{student.register_number}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Department</span><span className="font-semibold text-slate-700">{student.department}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Book ID</span><span className="font-semibold text-slate-700">{lostReportItem.book_id}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Book Title</span><span className="font-semibold text-slate-700">{lostReportItem.book_title}</span></div>
            </div>

            <form onSubmit={handleSubmitLostDamagedReport} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Report Type</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as 'lost' | 'damaged')}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="lost">Lost</option>
                  <option value="damaged">Damaged</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Reason / Apology</label>
                <textarea
                  required
                  rows={3}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Explain what happened and apologize for the inconvenience..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                />
              </div>

              {reportType === 'damaged' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Damage Description</label>
                  <textarea
                    rows={2}
                    value={damageDescription}
                    onChange={(e) => setDamageDescription(e.target.value)}
                    placeholder="Describe the damage (torn pages, water damage, etc.)"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                  />
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setLostReportItem(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportLoading}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  {reportLoading ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
              </form>
          </div>
        </div>
      )}

      {/* --- Submit Payment Receipt Modal --- */}
      {receiptItem && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-5 sm:p-6 relative max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-slate-900 text-sm mb-1">Submit Payment Receipt</h3>
            <p className="text-[11px] text-slate-500 mb-4">
              Pay the settlement amount at the College Fees Department, then enter your receipt / transaction reference below.
            </p>

            <div className="bg-slate-50 border border-slate-100 p-3 rounded-xl mb-4 space-y-1">
              <div className="flex justify-between text-[11px]"><span className="text-slate-400">Book</span><span className="font-semibold text-slate-700">{receiptItem.book_title}</span></div>
              <div className="flex justify-between text-[11px]"><span className="text-slate-400">Amount to Pay</span><span className="font-bold text-rose-600">₹{receiptItem.settlement_amount ?? 0}</span></div>
              {receiptItem.settlement_apology_message && (
                <p className="text-[10px] text-slate-500 italic pt-1">{receiptItem.settlement_apology_message}</p>
              )}
            </div>

            <form onSubmit={handleSubmitReceipt} className="space-y-3">
              {/* Payment Method Selection */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-2 uppercase">Payment Method</label>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 cursor-pointer transition-all text-xs font-semibold ${
                      paymentMethod === 'paid'
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="paid"
                      checked={paymentMethod === 'paid'}
                      onChange={() => setPaymentMethod('paid')}
                      className="sr-only"
                    />
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    Paid
                  </label>
                  <label
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 cursor-pointer transition-all text-xs font-semibold ${
                      paymentMethod === 'sem_fees'
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="sem_fees"
                      checked={paymentMethod === 'sem_fees'}
                      onChange={() => setPaymentMethod('sem_fees')}
                      className="sr-only"
                    />
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    Sem Fees
                  </label>
                </div>
              </div>

              {paymentMethod === 'paid' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Upload Receipt Photo</label>
                  <input
                    type="file"
                    accept="image/*"
                    required={paymentMethod === 'paid'}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const dataUrl = await readImageFileAsDataUrl(file);
                        setReceiptPhoto(dataUrl);
                        setReceiptPreview(dataUrl);
                      } catch (err: any) {
                        setError(err.message || 'Invalid image file.');
                      }
                    }}
                    className="w-full text-xs border border-slate-200 rounded-xl file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold text-slate-500 hover:file:bg-blue-100"
                  />
                  {receiptPreview && (
                    <div className="mt-2 rounded-xl overflow-hidden border border-slate-200">
                      <img src={receiptPreview} alt="Receipt preview" className="max-h-32 mx-auto object-contain" />
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === 'sem_fees' && (
                <div className="p-3 bg-blue-50 text-blue-700 border border-blue-100 rounded-xl text-[11px] font-medium">
                  <p>You have selected <strong>Pay via Semester Fees</strong>. The amount will be added to your semester fees. No receipt upload is needed.</p>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setReceiptItem(null);
                    setReceiptPhoto('');
                    setReceiptPreview('');
                    setPaymentMethod('paid');
                  }}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={receiptLoading}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 text-xs rounded-xl transition-all"
                >
                  {receiptLoading ? 'Submitting...' : 'Submit Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}