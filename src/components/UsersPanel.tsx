import React, { useMemo, useState } from 'react';
import { Users, GraduationCap, UserRound, Mail, Phone, Building2 } from 'lucide-react';

type UserType = 'students' | 'staff';

export default function UsersPanel({
  students,
  staffList,
}: {
  students: any[];
  staffList: any[];
}) {
  const [userType, setUserType] = useState<UserType>('students');

  const data = userType === 'students' ? students : staffList;
  const title = userType === 'students' ? 'Registered Students Directory' : 'Registered Staff Directory';

  const rows = useMemo(() => {
    if (!Array.isArray(data)) return [];
    return data;
  }, [data]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Official directory of registered {userType}, tracking borrowings count, active loans, and fines.
            </p>
          </div>
        </div>

        <div className="flex gap-2 w-full sm:w-auto">
          <button
            onClick={() => setUserType('students')}
            className={`flex-1 sm:flex-none px-3 py-2 text-xs rounded-xl font-semibold transition-all border ${
              userType === 'students'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <GraduationCap className="w-4 h-4 inline mr-1.5" />
            Students ({students.length})
          </button>
          <button
            onClick={() => setUserType('staff')}
            className={`flex-1 sm:flex-none px-3 py-2 text-xs rounded-xl font-semibold transition-all border ${
              userType === 'staff'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <UserRound className="w-4 h-4 inline mr-1.5" />
            Staff ({staffList.length})
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-12 text-center text-slate-400">
          <Mail className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="text-xs font-medium">No {userType} records found.</p>
        </div>
      ) : (
        <>
          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-slate-100">
            {rows.map((u: any) => {
              const name = u.name || u.username || '—';
              const id =
                userType === 'students'
                  ? u.register_number || u.student_id || '—'
                  : u.staff_id || '—';
              const initials =
                name
                  .split(' ')
                  .filter(Boolean)
                  .map((w: string) => w[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase() || 'US';
              const email = u.email || '—';
              const phone = u.phone || '—';
              const totalBorrowCount = u.totalBorrowCount ?? 0;
              const activeBorrowCount = u.activeBorrowCount ?? 0;
              const totalFines = u.totalFines ?? 0;

              return (
                <div key={u.student_id || u.staff_id || email} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-[11px] font-bold text-slate-700 shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 block truncate">{name}</span>
                        <span className="text-[10px] text-blue-600 font-bold uppercase">{id}</span>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0 ${
                        activeBorrowCount > 0
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {activeBorrowCount} active
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-600 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-semibold">
                        {u.department || '—'}
                        {userType === 'students' && u.year ? ` • ${u.year}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="break-all">{email}</span>
                    </div>
                    {userType === 'students' && (
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <Phone className="w-3 h-3 shrink-0" />
                        <span>{phone}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                    <span className="text-slate-500">
                      Total Borrows: <strong className="text-slate-800">{totalBorrowCount}</strong>
                    </span>
                    <span className={`font-bold ${totalFines > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                      Fines: ₹{totalFines}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                <th className="p-4">User Details</th>
                <th className="p-4">Department / Year</th>
                <th className="p-4">Official Contact</th>
                <th className="p-4 text-center">Total Borrows</th>
                <th className="p-4 text-center">Active Loans</th>
                <th className="p-4 text-center">Accumulated Fines</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((u: any) => {
                const name = u.name || u.username || '—';
                const id =
                  userType === 'students'
                    ? u.register_number || u.student_id || '—'
                    : u.staff_id || '—';
                const initials = name
                  .split(' ')
                  .filter(Boolean)
                  .map((w: string) => w[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase() || 'US';
                const email = u.email || '—';
                const phone = u.phone || '—';
                const totalBorrowCount = u.totalBorrowCount ?? 0;
                const activeBorrowCount = u.activeBorrowCount ?? 0;
                const totalFines = u.totalFines ?? 0;

                return (
                  <tr
                    key={u.student_id || u.staff_id || email}
                    className="hover:bg-slate-50/30"
                  >
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-[11px] font-bold text-slate-700 shadow-inner">
                          {initials}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900 text-xs block">{name}</span>
                          <span className="text-[10px] text-blue-600 font-bold uppercase">{id}</span>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-slate-700">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{u.department || '—'}</span>
                      </div>
                      {userType === 'students' && (
                        <p className="text-[10px] text-slate-400 font-normal pl-5">{u.year}</p>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2 text-slate-600 font-medium">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="break-all">{email}</span>
                      </div>
                      {userType === 'students' && (
                        <div className="flex items-center gap-2 text-slate-400 mt-1 text-[11px]">
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{phone}</span>
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-center text-xs font-bold text-slate-700">
                      {totalBorrowCount}
                    </td>
                    <td className="p-4 text-center text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          activeBorrowCount > 0
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {activeBorrowCount} active
                      </span>
                    </td>
                    <td
                      className={`p-4 text-center font-bold text-xs ${
                        totalFines > 0 ? 'text-rose-600' : 'text-slate-400'
                      }`}
                    >
                      ₹{totalFines}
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
  );
}
