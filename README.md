# Campus Library Management System

A full-stack library management system built for a college library, supporting three
distinct portals — **Student**, **Staff**, and **Admin** — with role-based authentication,
a searchable book catalog, borrow request/approval workflows, overdue fine tracking, and a
complete lost/damaged book settlement process.

## Features

- **Three role-based portals**: Student, Staff, and Admin, each with their own login and dashboard.
- **Book catalog** with search and filtering by category, author, department, and availability.
- **Borrow request workflow**: students/staff request books, admin approves or rejects, with a 15-day maximum borrow period.
- **Automatic overdue fine calculation** (₹5/day).
- **Lost/Damaged book settlement flow**:
  - Borrower reports a book as lost or damaged.
  - Admin reviews and sets a settlement fee with an apology message.
  - Borrower pays and confirms via one of three methods:
    - Upload a payment receipt photo
    - Add to semester fees (students)
    - Deduct from salary (staff)
  - Admin verifies and finalizes the return. Lost books are removed from stock; damaged books are restocked after settlement.
- **Automated email notifications** for registration, login, request approval/rejection, due-date reminders, overdue alerts, and settlement confirmations.
- **Admin dashboard** with live stats, activity logs, email logs, and category/department charts.
- **Staff self-provisioning**: staff accounts are created automatically on first login with a validated department.

## Tech Stack

- **Frontend**: React, TypeScript
- **Backend**: Express, TypeScript, Node.js
- **Database**: MySQL
- **Auth**: JWT (JSON Web Tokens), bcrypt password hashing
- **Email**: Nodemailer (or equivalent mailer utility)
- **Build tool**: Vite

## Getting Started

### Prerequisites
- Node.js (v18+)
- MySQL (v8+)

### Installation

```bash
git clone https://github.com/<your-username>/campus-library-management-system.git
cd campus-library-management-system
npm install
```

### Environment Variables

Create a `.env` file in the project root:

```env
PORT=4000
JWT_SECRET=your_secret_signing_key_here
NODE_ENV=development

DB_HOST=localhost
DB_USER=your_mysql_user
DB_PASSWORD=your_mysql_password
DB_NAME=library_management_system

EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_USER=your_email@example.com
EMAIL_PASSWORD=your_email_password
```

### Database Setup

Run the SQL schema (tables: `admins`, `staffs`, `students`, `books`, `borrow_requests`,
`borrow_history`, `email_logs`, `activity_logs`) against your MySQL instance, then run:

```sql
ALTER TABLE borrow_history
  ADD COLUMN receipt_reference VARCHAR(255) NULL,
  ADD COLUMN receipt_submitted_at DATETIME NULL;

ALTER TABLE borrow_history
  MODIFY COLUMN status ENUM(
    'borrowed',
    'overdue',
    'returned',
    'lost_pending_admin',
    'damaged_pending_admin',
    'lost_resolved',
    'damaged_resolved',
    'lost_receipt_submitted',
    'damaged_receipt_submitted'
  ) NOT NULL;
```

### Run

```bash
npm run dev
```

The app will be available at `http://localhost:4000`.

### Default Admin Login

On first run, a default admin account is seeded automatically:

- **Username**: `sankaralibraryadmin@sankara.ac.in`
- **Password**: `sanlib`

Change this password after first login.

## Project Structure

```
├── server.ts                  # Express server & API routes
├── src/
│   ├── db/
│   │   └── dbManager.ts       # MySQL read/write layer
│   ├── types.ts                # Shared TypeScript types
│   ├── utils/
│   │   └── mailer.ts           # Email notification utility
│   ├── api.ts                  # Frontend API client
│   ├── StudentDashboard.tsx
│   ├── StaffDashboard.tsx
│   ├── AdminDashboard.tsx
│   └── LandingPage.tsx         # Login/registration for all roles
└── dist/                        # Production build output
```

## License

This project is provided as-is for educational and institutional use.