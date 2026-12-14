/**
 * Client-side API integration layer for Library Management System
 */

const API_BASE = '/api';

export function getToken(): string | null {
  return localStorage.getItem('lms_token');
}

export function setToken(token: string) {
  localStorage.setItem('lms_token', token);
}

export function clearToken() {
  localStorage.removeItem('lms_token');
}

async function request<T>(
  endpoint: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: any
): Promise<T> {
  const token = getToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    method,
    headers,
  };

  if (body !== undefined) {
    config.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${endpoint}`, config);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Request failed with status ${response.status}`);
  }

  return response.json();
}

export const api = {
  // Auth
  registerStudent: (data: any) => request<any>('/auth/student/register', 'POST', data),
  loginStudent: (data: any) => request<any>('/auth/student/login', 'POST', data),
  loginAdmin: (data: any) => request<any>('/auth/admin/login', 'POST', data),
  loginStaff: (data: any) => request<any>('/auth/staff/login', 'POST', data),
  devLogin: (role: 'student' | 'staff' | 'admin') => request<any>('/auth/dev-login', 'POST', { role }),
  getMe: () => request<any>('/auth/me', 'GET'),

  // Books
  getBooks: (filters?: {
    search?: string;
    category?: string;
    author?: string;
    department?: string;
    availability?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, val]) => {
        if (val) params.append(key, val);
      });
    }
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return request<any[]>(`/books${queryStr}`, 'GET');
  },
  addBook: (bookData: any) => request<any>('/books', 'POST', bookData),
  editBook: (id: string, bookData: any) => request<any>(`/books/${id}`, 'PUT', bookData),
  deleteBook: (id: string) => request<any>(`/books/${id}`, 'DELETE'),

  // Borrow Requests
  getRequests: () => request<any[]>('/requests', 'GET'),
  submitRequest: (data: { book_id: string; borrow_date: string; return_date: string }) =>
    request<any>('/requests', 'POST', data),
  approveRequest: (id: string) => request<any>(`/requests/${id}/approve`, 'POST'),
  rejectRequest: (id: string, remark?: string) => request<any>(`/requests/${id}/reject`, 'POST', { remark }),

  // History & Returns
  getHistory: () => request<any[]>('/history', 'GET'),
  returnBook: (id: string) => request<any>(`/history/${id}/return`, 'POST'),

  // Lost / Damaged workflow
  reportLostDamaged: (data: {
    borrow_id: string;
    reason: string;
    damage_description?: string;
    report_type: 'lost' | 'damaged';
  }) => request<any>(`/history/${data.borrow_id}/report-lost-damaged`, 'POST', data),

  adminSetSettlement: (data: {
    borrow_id: string;
    settlement_amount: number;
    settlement_apology_message: string;
  }) => request<any>(`/history/${data.borrow_id}/resolve-lost-damaged`, 'POST', data),

  submitPaymentReceipt: (borrowId: string, receipt_photo: string, payment_method: string) =>
    request<any>(`/history/${borrowId}/submit-payment-receipt`, 'POST', { receipt_photo, payment_method }),

  // Notifications
  getMyEmails: () => request<any[]>('/emails/my', 'GET'),

  // Admin specifics
  getStats: () => request<any>('/admin/stats', 'GET'),
  getReports: () => request<any>('/admin/reports', 'GET'),
  getStudents: () => request<any[]>('/students', 'GET'),
  getStaffs: () => request<any[]>('/staffs', 'GET'),
  triggerReminders: () => request<any>('/reminders/trigger-check', 'POST'),
};
