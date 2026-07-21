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

  const title = userType === 'students' ? 'Users - Students' : 'Users - Staff';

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
              View and verify registered users.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setUserType('students')}
            className={`px-3 py-2 text-xs rounded-xl font-semibold transition-all border ${
              userType === 'students'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <GraduationCap className="w-4 h-4 inline mr-2" />
            Student
          </button>
          <button
            onClick={() => setUserType('staff')}
            className={`px-3 py-2 text-xs rounded-xl font-semibold transition-all border ${
              userType === 'staff'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <UserRound className="w-4 h-4 inline mr-2" />
            Staff
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-12 text-center text-slate-400">
          <Mail className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="text-xs font-medium">No {userType} records found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                <th className="p-4">Name</th>
                <th className="p-4">ID</th>
                <th className="p-4">Contact</th>
                <th className="p-4">Department / Year</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((u: any) => {
                const name = u.name || u.username || '—';
                const id =
                  userType === 'students'
                    ? u.register_number || u.student_id || '—'
                    : u.staff_id || u.staff_number || u.staff_email || u.id || '—';
                const email = u.email || u.staff_email || '—';
                const phone = u.phone || u.phone_number || '—';

                const deptYear =
                  userType === 'students'
                    ? `${u.department || '—'}${u.year ? ` / ${u.year}` : ''}`
                    : `${u.department || u.role || '—'}`;

                return (
                  <tr key={u.student_id || u.staff_id || u.register_number || email} className="hover:bg-slate-50/30">
                    <td className="p-4 font-bold text-slate-900">{name}</td>
                    <td className="p-4 text-slate-600 font-semibold">{id}</td>
                    <td className="p-4">
                      <div className="flex items-center gap-2 text-slate-600 font-medium">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span className="break-all">{email}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-500 mt-1 font-medium">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{phone}</span>
                      </div>
                    </td>
                    <td className="p-4 text-slate-500">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-semibold">{deptYear}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

