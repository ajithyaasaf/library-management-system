/**
 * Shared Type Definitions for Library Management System
 */

export type UserRole = 'admin' | 'student' | 'staff';
export type RequesterRole = 'student' | 'staff';
export type PaymentMethod = 'paid' | 'salary_deduction' | 'sem_fees';

export type BorrowStatus =
  | 'borrowed'
  | 'overdue'
  | 'returned'
  | 'lost_pending_admin'
  | 'damaged_pending_admin'
  | 'lost_resolved'
  | 'damaged_resolved'
  | 'lost_receipt_submitted'
  | 'damaged_receipt_submitted';

export interface Admin {
  admin_id: string;
  username: string;
  password?: string; // Excluded in client-side responses
}

export interface Staff {
  staff_id: string;
  email: string;
  name: string;
  department: string;
  password?: string; // Excluded in client-side responses
  totalBorrowCount?: number;
  activeBorrowCount?: number;
  totalFines?: number;
}

export interface Student {
  student_id: string;
  register_number: string;
  name: string;
  department: string;
  year: string;
  email: string;
  phone: string;
  password?: string; // Excluded in client-side responses
  profile_photo?: string;
  totalBorrowCount?: number;
  activeBorrowCount?: number;
  totalFines?: number;
}

export interface Book {
  book_id: string;
  book_title: string;
  author: string;
  publisher: string;
  category: string;
  ISBN: string;
  total_quantity: number;
  available_quantity: number;
  shelf_number: string;
  status: 'available' | 'out_of_stock';
  book_cover?: string;
  qr_code?: string;
}

export interface BorrowRequest {
  request_id: string;
  student_id?: string;
  requester_role: RequesterRole;
  requester_id: string;
  book_id: string;
  request_date: string;
  borrow_date: string;
  return_date: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_remark?: string;
  // Joined fields for ease of UI rendering
  student_name?: string;
  student_register?: string;
  staff_name?: string;
  staff_email?: string;
  book_title?: string;
}

export interface BorrowHistory {
  borrow_id: string;
  student_id?: string;
  requester_role: RequesterRole;
  requester_id: string;
  book_id: string;
  borrow_date: string;
  due_date: string;
  returned_date?: string;

  // Overdue fine (used for overdue/return workflow)
  fine: number;

  // Lost/Damaged workflow settlement amount (admin-set)
  settlement_amount?: number;
  settlement_apology_message?: string;

  // Payment receipt submitted by the borrower after settlement is set
  receipt_reference?: string;
  receipt_public_id?: string;
  receipt_submitted_at?: string;
  payment_method?: PaymentMethod;

  // Physical condition report fields
  lost_or_damaged_reason?: string;
  damage_description?: string;

  // Workflow status
  status: BorrowStatus;

  // Joined fields
  student_name?: string;
  student_register?: string;
  staff_name?: string;
  staff_email?: string;
  book_title?: string;
}

export interface EmailLog {
  log_id: string;
  to_email: string;
  subject: string;
  body: string;
  sent_date: string;
  type: 'reminder_due' | 'reminder_overdue' | 'request_status';
}

export interface AdminActivityLog {
  log_id: string;
  admin_username: string;
  action: string;
  timestamp: string;
  details: string;
}

export interface DashboardStats {
  totalBooks: number;
  availableBooks: number;
  borrowedBooks: number;
  pendingRequests: number;
  overdueBooks: number;
  totalStudents: number;
  totalStaffs?: number;
}
