import React, { useEffect, useState } from 'react';

import {
  Book,
  Search,
  ClipboardCheck,
  History,
  LogOut,
  Filter,
  AlertCircle,
  BookOpen,
  BookMarked,
  Calendar,
  Mail
} from 'lucide-react';
import { api, clearToken } from '../utils/api';
import { BOOK_CATEGORIES, MAX_BORROW_DAYS } from '../constants';
import { readImageFileAsDataUrl } from '../utils/fileHelpers';
import { Book as BookType, BorrowRequest, BorrowHistory } from '../types';

interface StaffDashboardProps {
  staff: any;
  onLogout: () => void;
}

export default function StaffDashboard({ staff, onLogout }: StaffDashboardProps) {
  const [activeTab, setActiveTab] = useState<'catalog' | 'my-requests' | 'history' | 'emails'>('catalog');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [books, setBooks] = useState<BookType[]>([]);
  const [requests, setRequests] = useState<BorrowRequest[]>([]);
  const [history, setHistory] = useState<BorrowHistory[]>([]);
  const [emails, setEmails] = useState<any[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [author, setAuthor] = useState('');
  const [availability, setAvailability] = useState('');

  // Request modal
  const [selectedBook, setSelectedBook] = useState<BookType | null>(null);
  const [borrowDate, setBorrowDate] = useState(new Date().toISOString().split('T')[0]);
  const [returnDate, setReturnDate] = useState(() => {
    const defaultReturn = new Date();
    defaultReturn.setDate(defaultReturn.getDate() + 10);
    return defaultReturn.toISOString().split('T')[0];
  });
  const [requestLoading, setRequestLoading] = useState(false);

  const categories = BOOK_CATEGORIES;

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [booksRes, reqRes, histRes, emailsRes] = await Promise.all([
        api.getBooks({ search, category, author, availability }),
        api.getRequests(),
        api.getHistory(),
        api.getMyEmails().catch(() => []),
      ]);
      setBooks(booksRes);
      setRequests(reqRes);
      setHistory(histRes);
      setEmails(emailsRes);
    } catch (e: any) {
      setError('Failed to refresh staff dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, category, author, availability]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitBorrowRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook) return;

    const bDate = new Date(borrowDate);
    const rDate = new Date(returnDate);
    const diffDays = Math.ceil((rDate.getTime() - bDate.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
      setError('Return date must fall after the borrow date.');
      return;
    }
    if (diffDays > MAX_BORROW_DAYS) {
      setError(`Maximum borrowing period is ${MAX_BORROW_DAYS} days.`);
      return;
    }

    setRequestLoading(true);
    setError('');
    setSuccess('');
    try {
      // Same schema as student: use /api/requests
      await api.submitRequest({
      
        book_id: selectedBook.book_id,
        borrow_date: borrowDate,
        return_date: returnDate
      });

      setSuccess(`Request submitted: "${selectedBook.book_title}"`);
      setSelectedBook(null);
      await loadData();
    } catch (err: any) {
      console.error('submitBorrowRequest error:', err);
      const msg = err?.message || (typeof err === 'string' ? err : JSON.stringify(err));
      setError(msg || 'Failed to submit request');
    } finally {
      setRequestLoading(false);
    }
  };

  const requestReturn = async (borrowId: string) => {
    if (!window.confirm('Confirm the physical return to the front desk. Proceed?')) return;
    try {
      setError('');
      setSuccess('');
      await api.returnBook(borrowId);
      setSuccess('Return processed successfully.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to process return');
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
  const [paymentMethod, setPaymentMethod] = useState<'paid' | 'salary_deduction'>('paid');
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
        : 'Salary deduction request submitted. The library will process it and finalize your return.';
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
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to submit report');
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="flex-1 bg-slate-50 flex flex-col" id="staff-dashboard">
      <header className="bg-white border-b border-slate-200 text-slate-800 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-xl">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-base block text-slate-900">CAMPUS LIBRARY</span>
              <p className="text-[10px] text-blue-600 tracking-widest font-semibold uppercase">Staff Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-3 border-r border-slate-200 pr-4">
              <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-slate-700">
                {(staff.name || 'SF').toString().split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-semibold leading-tight text-slate-800">{staff.name || 'Staff'}</p>
                <span className="text-[10px] text-slate-400 font-medium">{staff.email}</span>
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

      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Sidebar */}
        <div className="lg:col-span-3 space-y-6">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full -mr-6 -mt-6" />
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full border-2 border-blue-100 relative shadow-inner mb-3 bg-slate-100 flex items-center justify-center text-sm font-bold text-slate-700">
                {(staff.name || 'SF').toString().split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()}
              </div>
              <h3 className="font-bold text-slate-900 text-sm leading-tight">{staff.name || 'Staff'}</h3>
              <p className="text-[11px] text-blue-600 font-bold mt-0.5 tracking-wider uppercase">{staff.email}</p>

              <div className="w-full border-t border-slate-100 my-4 pt-4 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Department</span>
                  <span className="font-medium text-slate-700">{staff.department || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Email</span>
                  <span className="font-medium text-slate-700 break-all max-w-[160px] text-right">{staff.email}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
            <h4 className="text-[11px] tracking-wider text-slate-400 font-bold uppercase">Request Snapshot</h4>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="block text-xl font-black text-slate-900">{requests.filter(r => r.status === 'pending').length}</span>
                <span className="text-[10px] text-slate-500 font-medium">Pending</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="block text-xl font-black text-slate-900">{requests.filter(r => r.status === 'approved').length}</span>
                <span className="text-[10px] text-slate-500 font-medium">Approved</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="lg:col-span-9 space-y-6">
          <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm flex overflow-x-auto no-scrollbar gap-1" id="staff-tab-bar">
            <button
              onClick={() => setActiveTab('catalog')}
              className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'catalog'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <Book className="w-4 h-4 shrink-0" />
              Search & Request
            </button>
            <button
              onClick={() => setActiveTab('my-requests')}
              className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'my-requests'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              Request Status ({requests.length})
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`shrink-0 lg:flex-1 whitespace-nowrap flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'history'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              Borrow History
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

          {activeTab === 'catalog' && (
            <div className="space-y-6">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <div className="relative">
                  <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by book title, author, or ISBN..."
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
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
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
                      Clear
                    </button>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-slate-200">
                  <div className="animate-spin w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full mx-auto" />
                  <p className="text-xs text-slate-500 mt-2">Loading catalog...</p>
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
                              <span
                                className={
                                  isAvailable
                                    ? 'px-2 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full'
                                    : 'px-2 py-1 bg-slate-100 text-slate-500 text-[10px] font-bold rounded-full'
                                }
                              >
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
                                <button disabled className="bg-slate-200 text-slate-400 font-semibold py-1.5 px-3 rounded-xl text-[10px] cursor-not-allowed">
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

          {activeTab === 'my-requests' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50">
                <h3 className="font-bold text-slate-900 text-sm">My Staff Book Requests</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Track pending/approved/rejected requests. Admin approves/rejects.</p>
              </div>

              {loading ? (
                <div className="p-8 text-center">
                  <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full mx-auto" />
                </div>
              ) : requests.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <ClipboardCheck className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                  <p className="text-xs font-medium">No requests created yet.</p>
                </div>
              ) : (
                <>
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

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px] font-bold">
                          <th className="p-4">BOOK TITLE</th>
                          <th className="p-4">REQUEST DATE</th>
                        <th className="p-4">RANGE</th>
                        <th className="p-4">STATUS</th>
                        <th className="p-4">REMARK</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {requests.map((item) => (
                        <tr key={item.request_id} className="hover:bg-slate-50/50">
                          <td className="p-4 font-bold text-slate-900 max-w-xs truncate">{item.book_title}</td>
                          <td className="p-4 text-slate-500 font-medium">{item.request_date}</td>
                          <td className="p-4 text-slate-700 font-semibold">
                            {item.borrow_date} to {item.return_date}
                          </td>
                          <td className="p-4">
                            <span
                              className={`px-2 py-1 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                                item.status === 'pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : item.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="p-4 text-slate-500 max-w-[180px] truncate">{item.admin_remark || 'Waiting review...'}</td>
                        </tr>
                      ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Borrowing History</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">See active borrowed items and returned records.</p>
                </div>
                <span className="text-xs font-bold bg-white border border-slate-200 px-3 py-1 rounded-lg">
                  {history.length} Records
                </span>
              </div>

              {loading ? (
                <div className="p-8 text-center">
                  <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full mx-auto" />
                </div>
              ) : history.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <BookMarked className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                  <p className="text-xs font-medium">No borrowing records on file.</p>
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100">
                    {history.map((loan) => (
                      <div key={loan.borrow_id} className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-slate-900">{loan.book_title}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider shrink-0 ${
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
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              onClick={() => requestReturn(loan.borrow_id)}
                              className="flex-1 bg-slate-900 hover:bg-rose-600 text-white font-bold py-2 px-3 rounded-lg text-xs"
                            >
                              Mark Returned
                            </button>
                            <button
                              onClick={() => {
                                setLostReportItem(loan);
                                setReportType('lost');
                                setReportReason('');
                                setDamageDescription('');
                                setError('');
                                setSuccess('');
                              }}
                              className="flex-1 bg-white border border-rose-300 hover:bg-rose-50 text-rose-600 font-bold py-2 px-3 rounded-lg text-xs"
                            >
                              Report Lost/Damaged
                            </button>
                          </div>
                        ) : loan.status === 'lost_resolved' || loan.status === 'damaged_resolved' ? (
                          <div className="space-y-2 pt-1">
                            <p className="text-[11px] text-rose-700 font-semibold">Amount to pay: ₹{loan.settlement_amount ?? 0}</p>
                            <button
                              onClick={() => {
                                setReceiptItem(loan);
                                setReceiptPhoto('');
                                setReceiptPreview('');
                                setPaymentMethod('paid');
                                setError('');
                                setSuccess('');
                              }}
                              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded-lg text-xs"
                            >
                              Submit Payment Receipt
                            </button>
                          </div>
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
                          <th className="p-4">BORROW ID</th>
                        <th className="p-4">BOOK TITLE</th>
                        <th className="p-4">BORROWED</th>
                        <th className="p-4">DUE</th>
                        <th className="p-4">RETURNED</th>
                        <th className="p-4 text-center">STATUS</th>
                        <th className="p-4 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {history.map((loan) => (
                        <tr key={loan.borrow_id} className="hover:bg-slate-50/50">
                          <td className="p-4 font-mono text-[10px] text-slate-400">{loan.borrow_id}</td>
                          <td className="p-4 font-semibold text-slate-900 max-w-xs truncate">{loan.book_title}</td>
                          <td className="p-4 text-slate-500 font-semibold">{loan.borrow_date}</td>
                          <td className="p-4 text-slate-700 font-bold">{loan.due_date}</td>
                          <td className="p-4 text-slate-500 font-semibold">{loan.returned_date || 'N/A'}</td>
                          <td className="p-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                                loan.status === 'borrowed'
                                  ? 'bg-blue-100 text-blue-800'
                                  : loan.status === 'returned'
                                  ? 'bg-slate-100 text-slate-700'
                                  : loan.status === 'lost_receipt_submitted' || loan.status === 'damaged_receipt_submitted'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {loan.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="p-4 text-right">
                            {loan.status === 'borrowed' || loan.status === 'overdue' ? (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => requestReturn(loan.borrow_id)}
                                  className="bg-slate-900 hover:bg-rose-600 text-white font-bold py-1 px-2.5 rounded-lg text-[10px] transition-all"
                                >
                                  Mark Returned
                                </button>
                                <button
                                  onClick={() => {
                                    setLostReportItem(loan);
                                    setReportType('lost');
                                    setReportReason('');
                                    setDamageDescription('');
                                    setError('');
                                    setSuccess('');
                                  }}
                                  className="bg-white border border-rose-300 hover:bg-rose-50 text-rose-600 font-bold py-1 px-2.5 rounded-lg text-[10px] transition-all"
                                >
                                  Report Lost/Damaged
                                </button>
                              </div>
                            ) : loan.status === 'lost_pending_admin' || loan.status === 'damaged_pending_admin' ? (
                              <span className="text-[10px] text-slate-400 font-medium italic">Report submitted — awaiting library review</span>
                            ) : loan.status === 'lost_resolved' || loan.status === 'damaged_resolved' ? (
                              <div className="flex flex-col items-end gap-1">
                                <div className="text-[10px] text-rose-700 font-semibold text-right max-w-[220px]">
                                  Amount to pay: ₹{loan.settlement_amount ?? 0}
                                  {loan.settlement_apology_message && (
                                    <p className="text-slate-400 font-normal italic mt-0.5">{loan.settlement_apology_message}</p>
                                  )}
                                </div>
                                <button
                                  onClick={() => {
                                    setReceiptItem(loan);
                                    setReceiptPhoto('');
                                    setReceiptPreview('');
                                    setPaymentMethod('paid');
                                    setError('');
                                    setSuccess('');
                                  }}
                                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2.5 rounded-lg text-[10px] transition-all"
                                >
                                  Submit Payment Receipt
                                </button>
                              </div>
                            ) : loan.status === 'lost_receipt_submitted' || loan.status === 'damaged_receipt_submitted' ? (
                              <span className="text-[10px] text-amber-600 font-medium italic">Receipt submitted — awaiting library verification</span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium italic">Fine paid: ₹{loan.fine}</span>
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

      {selectedBook && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-5 sm:p-6 relative max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-slate-900 text-sm mb-1">Schedule Book Borrowing</h3>
            <p className="text-[11px] text-slate-500 mb-4">Request this textbook. Admin will approve/reject.</p>

            <div className="bg-slate-50 border border-slate-100 p-3 rounded-xl mb-4">
              <h4 className="font-bold text-xs text-slate-900 leading-tight">{selectedBook.book_title}</h4>
              <p className="text-[10px] text-slate-500 mt-0.5">by {selectedBook.author}</p>
              <span className="inline-block mt-1 text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase">
                Shelf: {selectedBook.shelf_number}
              </span>
            </div>

            <form onSubmit={submitBorrowRequest} className="space-y-4">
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
              <div className="flex justify-between"><span className="text-slate-400">Name</span><span className="font-semibold text-slate-700">{staff.name || 'Staff'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Staff ID</span><span className="font-semibold text-slate-700">{staff.staff_id}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Department</span><span className="font-semibold text-slate-700">{staff.department || 'N/A'}</span></div>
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

      {receiptItem && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 animate-fade-in">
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
                      paymentMethod === 'salary_deduction'
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="salary_deduction"
                      checked={paymentMethod === 'salary_deduction'}
                      onChange={() => setPaymentMethod('salary_deduction')}
                      className="sr-only"
                    />
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    Salary Deduction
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

              {paymentMethod === 'salary_deduction' && (
                <div className="p-3 bg-blue-50 text-blue-700 border border-blue-100 rounded-xl text-[11px] font-medium">
                  <p>You have selected <strong>Salary Deduction</strong>. The amount will be deducted from your monthly salary. No receipt upload is needed.</p>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setReceiptItem(null);
                    setReceiptPhoto('');
                    setReceiptPreview('');
                  }}
                  className="flex-1 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold py-2 text-xs rounded-xl transition-all"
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
