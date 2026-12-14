# Campus Library Management System

A full-stack library management system built for a college library, supporting three distinct portals — **Student**, **Staff**, and **Admin** — with role-based authentication, a searchable book catalog, borrow request/approval workflows, overdue fine tracking, and a complete lost/damaged book settlement process.

## Features

- **Three role-based portals**: Student, Staff, and Admin, each with their own login and dashboard.
- **Book catalog** with search and filtering by category, author, department, and availability.
- **Borrow request workflow**: students/staff request books, admin approves or rejects, with a 15-day maximum borrow period and row-level locking on book stock.
- **Automatic overdue fine calculation** (₹5/day).
- **Lost/Damaged book settlement flow**:
  - Borrower reports a book as lost or damaged.
  - Admin reviews and sets a settlement fee with a message.
  - Borrower pays and confirms via one of three methods:
    - Upload a payment receipt photo (stored via Cloudinary, with swappable local/R2 storage adapter)
    - Add to semester fees (students)
    - Deduct from salary (staff)
  - Admin verifies and finalizes the return. Lost books are removed from stock; damaged books are restocked after settlement.
- **Automated email notifications** via Resend (or SMTP fallback) and an in-app email log for students, staff, and admins.
- **Admin dashboard** with live stats, Users Directory (Students & Staff), activity logs, email logs, and category/department charts.
- **Staff self-provisioning**: staff accounts (`@americancollege.edu`) are created automatically on first login with a validated department.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts
- **Backend**: Express, TypeScript, Node.js
- **Database**: PostgreSQL (Neon serverless-ready via `pg` with automatic schema initialization)
- **Media Storage**: Cloudinary (`src/utils/storage.ts` adapter with local fallback)
- **Auth**: JWT (JSON Web Tokens), bcrypt password hashing
- **Email**: Resend API (with optional Nodemailer SMTP fallback)
- **Build tool**: Vite & esbuild

## Getting Started

### Prerequisites
- Node.js (v18+)
- PostgreSQL (Neon or local Postgres)

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```env
PORT=4000
NODE_ENV=development
JWT_SECRET=your_secret_signing_key_here

DATABASE_URL=postgresql://user:password@ep-example.region.aws.neon.tech/neondb?sslmode=require

STORAGE_PROVIDER=cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

RESEND_API_KEY=re_your_api_key
RESEND_FROM=College Library <onboarding@resend.dev>
```

### Database Setup

Tables and indexes (`admins`, `staffs`, `students`, `books`, `borrow_requests`, `borrow_history`, `email_logs`, `activity_logs`) are created automatically on server startup by `ensureSchema()` in `src/db/schema.ts`.

### Run

```bash
npm run dev
```

The app will be available at `http://localhost:4000`.

### Default Admin Login

On first run, a default admin account is seeded automatically:

- **Username**: `libraryadmin@americancollege.edu`
- **Password**: `sanlib`

Change this password after first login.

## Project Structure

```
├── server.ts                      # Express server entry & Vite/static serving
├── src/
│   ├── constants.ts               # Shared departments, categories, and business limits
│   ├── types.ts                   # Shared TypeScript types
│   ├── db/
│   │   ├── connection.ts          # pg connection pool & transaction helper
│   │   ├── schema.ts              # Idempotent PostgreSQL DDL schema & indexes
│   │   └── dbManager.ts           # Targeted SQL queries & transactional domain ops
│   ├── middleware/
│   │   └── auth.ts                # JWT verification & role guards
│   ├── routes/
│   │   ├── authRoutes.ts          # Student, Staff, Admin auth & /me
│   │   ├── bookRoutes.ts          # Catalog search & CRUD
│   │   ├── requestRoutes.ts       # Borrow request submit/approve/reject
│   │   ├── historyRoutes.ts       # Loans, lost/damaged, receipts & returns
│   │   └── adminRoutes.ts         # Stats, reports, users, emails & reminders
│   ├── utils/
│   │   ├── api.ts                 # Frontend API client
│   │   ├── fileHelpers.ts         # Client-side image validation & Data URL reader
│   │   ├── mailer.ts              # Resend / SMTP / DB outbox email dispatcher
│   │   └── storage.ts             # Cloudinary / local media storage adapter
│   └── components/
│       ├── LandingPage.tsx
│       ├── StudentDashboard.tsx
│       ├── StaffDashboard.tsx
│       ├── AdminDashboard.tsx
│       └── UsersPanel.tsx
└── dist/                          # Production build output
```
