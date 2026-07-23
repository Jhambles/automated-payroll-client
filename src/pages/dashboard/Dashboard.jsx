import { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import { getDashboardStats } from '../../services/dashboardService'
import { getUser } from '../../services/authService'

export default function Dashboard() {
  const user              = getUser()
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getDashboardStats()
      .then(r => setStats(r.data))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-400 text-sm">Loading dashboard...</div>
      </div>
    </Layout>
  )

  const role = user?.systemRole

  return (
    <Layout>
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">Dashboard</h2>
        <p className="text-gray-500 text-sm mt-1">
          Welcome back, <strong>{user?.fullName}</strong>
          {stats?.scopeDepartments?.length > 0 && (
            <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
              {stats.scopeDepartments.join(' · ')} Dept{stats.scopeDepartments.length > 1 ? 's' : ''}
            </span>
          )}
        </p>
        <p className="text-xs text-gray-400 mt-0.5">
          Current week: {stats?.weekStart} — {stats?.weekEnd}
        </p>
      </div>

      {/* ── EMPLOYEE view ─────────────────────────────────────────────────── */}
      {role === 'EMPLOYEE' && stats?.myData && (
        <EmployeeDashboard data={stats.myData} />
      )}

      {/* ── OPERATIONS view (Clerk, SiteAdmin, SuperAdmin) ────────────────── */}
      {role !== 'EMPLOYEE' && stats && (
        <OperationsDashboard stats={stats} role={role} />
      )}
    </Layout>
  )
}

// ── Employee's own view ───────────────────────────────────────────────────────
function EmployeeDashboard({ data }) {
  return (
    <div className="max-w-xl space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <StatCard
          icon="bi-calendar-check"
          label="Days Attended This Week"
          value={data.daysAttendedThisWeek}
          color="blue" />
        <StatCard
          icon="bi-cash-stack"
          label="Latest Payroll Status"
          value={data.latestPayrollStatus}
          color={data.latestPayrollStatus === 'APPROVED' ? 'green' : 'yellow'} />
      </div>
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <p className="text-sm text-gray-500 mb-1">Latest Net Pay</p>
        <p className="text-3xl font-bold text-blue-700">₱{Number(data.latestNetPay).toFixed(2)}</p>
        <p className="text-xs text-gray-400 mt-1">{data.latestWeekStart} — {data.latestWeekEnd}</p>
      </div>
    </div>
  )
}

// ── Operations view ───────────────────────────────────────────────────────────
function OperationsDashboard({ stats, role }) {
  const isSuperAdmin = role === 'SUPER_ADMIN'

  const payrollTotal = (stats.pendingPayroll ?? 0) +
                       (stats.generatedPayroll ?? 0) +
                       (stats.approvedPayroll ?? 0)

  return (
    <div className="space-y-6">

      {/* Top stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon="bi-people"        label="Total Employees"    value={stats.totalEmployees}  color="blue" />
        <StatCard icon="bi-person-check"  label="Present Today"      value={stats.presentToday}    color="green" />
        <StatCard icon="bi-graph-up"      label="Attendance Rate"    value={`${stats.attendanceRate}%`} color="purple" />
        <StatCard icon="bi-cash-coin"     label="Net Pay Approved"   value={`₱${Number(stats.totalNetPay).toLocaleString()}`} color="emerald" />
      </div>

      {/* Payroll this week */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <i className="bi bi-cash-stack text-blue-600"></i>
          This Week's Payroll
          <span className="text-xs text-gray-400 font-normal ml-1">({payrollTotal} total)</span>
        </h3>
        <div className="grid grid-cols-3 gap-4">
          <PayrollStatusCard label="Pending"   count={stats.pendingPayroll}   total={payrollTotal} color="gray" />
          <PayrollStatusCard label="Generated" count={stats.generatedPayroll} total={payrollTotal} color="yellow" />
          <PayrollStatusCard label="Approved"  count={stats.approvedPayroll}  total={payrollTotal} color="green" />
        </div>
        {/* Progress bar */}
        {payrollTotal > 0 && (
          <div className="mt-4">
            <div className="flex h-3 rounded-full overflow-hidden bg-gray-100">
              <div className="bg-yellow-400 transition-all" style={{ width: `${(stats.generatedPayroll/payrollTotal)*100}%` }} />
              <div className="bg-green-500 transition-all"  style={{ width: `${(stats.approvedPayroll/payrollTotal)*100}%` }} />
            </div>
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>Generated: {stats.generatedPayroll}</span>
              <span>Approved: {stats.approvedPayroll}</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom row */}
      <div className={`grid gap-4 ${isSuperAdmin ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 lg:grid-cols-2'}`}>

        {/* Department breakdown — SuperAdmin only */}
        {isSuperAdmin && stats.deptBreakdown?.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
              <i className="bi bi-building text-blue-600"></i>
              Employees by Department
            </h3>
            <div className="space-y-3">
              {stats.deptBreakdown.map(d => (
                <div key={d.department}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-700">{d.department ?? 'Unassigned'}</span>
                    <span className="font-medium text-gray-800">{d.count}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-2 bg-blue-500 rounded-full"
                      style={{ width: `${(d.count / stats.totalEmployees) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Role breakdown — SuperAdmin only */}
        {isSuperAdmin && stats.roleBreakdown?.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
              <i className="bi bi-shield-check text-blue-600"></i>
              Users by Role
            </h3>
            <div className="space-y-3">
              {stats.roleBreakdown.map(r => {
                const colors = {
                  SUPER_ADMIN: 'bg-purple-500',
                  CLERK:       'bg-blue-500',
                  SITE_ADMIN:  'bg-green-500',
                  EMPLOYEE:    'bg-gray-400',
                }
                const badges = {
                  SUPER_ADMIN: 'bg-purple-100 text-purple-700',
                  CLERK:       'bg-blue-100 text-blue-700',
                  SITE_ADMIN:  'bg-green-100 text-green-700',
                  EMPLOYEE:    'bg-gray-100 text-gray-600',
                }
                return (
                  <div key={r.role} className="flex items-center justify-between">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${badges[r.role] ?? 'bg-gray-100 text-gray-600'}`}>
                      {r.role}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div className={`h-2 rounded-full ${colors[r.role] ?? 'bg-gray-400'}`}
                          style={{ width: `${(r.count / stats.totalEmployees) * 100}%` }} />
                      </div>
                      <span className="text-sm font-medium text-gray-700 w-6 text-right">{r.count}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Recent activity — SuperAdmin only */}
        {isSuperAdmin && stats.recentActivity?.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
              <i className="bi bi-clock-history text-blue-600"></i>
              Recent Activity
            </h3>
            <div className="space-y-3">
              {stats.recentActivity.map((a, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="w-7 h-7 bg-blue-50 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                    <i className={`text-xs text-blue-600 ${actionIcon(a.action)}`}></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-gray-700 truncate">{a.details}</p>
                    <p className="text-xs text-gray-400">{a.userName} · {a.createdAt}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Attendance rate card — Clerk/SiteAdmin */}
        {!isSuperAdmin && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <h3 className="font-semibold text-gray-700 mb-1 flex items-center gap-2">
              <i className="bi bi-calendar-week text-blue-600"></i>
              Attendance This Week
            </h3>
            {/* Show all managed departments */}
            {stats.scopeDepartments?.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-4">
                {stats.scopeDepartments.map(d => (
                  <span key={d} className="text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full font-medium">
                    {d}
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center justify-center">
              <div className="text-center">
                <p className="text-5xl font-bold text-blue-600">{stats.attendanceRate}%</p>
                <p className="text-sm text-gray-400 mt-2">
                  Present today: {stats.presentToday} / {stats.totalEmployees}
                </p>
              </div>
            </div>
            <div className="mt-4 h-3 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-3 bg-blue-500 rounded-full transition-all"
                style={{ width: `${stats.attendanceRate}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, color }) {
  const colors = {
    blue:    { bg: 'bg-blue-50',   border: 'border-blue-200',   icon: 'bg-blue-600',    text: 'text-blue-700' },
    green:   { bg: 'bg-green-50',  border: 'border-green-200',  icon: 'bg-green-600',   text: 'text-green-700' },
    yellow:  { bg: 'bg-yellow-50', border: 'border-yellow-200', icon: 'bg-yellow-500',  text: 'text-yellow-700' },
    purple:  { bg: 'bg-purple-50', border: 'border-purple-200', icon: 'bg-purple-600',  text: 'text-purple-700' },
    emerald: { bg: 'bg-emerald-50',border: 'border-emerald-200',icon: 'bg-emerald-600', text: 'text-emerald-700' },
  }
  const c = colors[color] ?? colors.blue

  return (
    <div className={`${c.bg} border ${c.border} rounded-xl p-5 flex items-center gap-4`}>
      <div className={`${c.icon} w-11 h-11 rounded-xl flex items-center justify-center shadow-sm shrink-0`}>
        <i className={`bi ${icon} text-white text-xl`}></i>
      </div>
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className={`text-2xl font-bold ${c.text}`}>{value}</p>
      </div>
    </div>
  )
}

function PayrollStatusCard({ label, count, total, color }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  const colors = {
    gray:   { text: 'text-gray-600',  bg: 'bg-gray-100' },
    yellow: { text: 'text-yellow-700',bg: 'bg-yellow-100' },
    green:  { text: 'text-green-700', bg: 'bg-green-100' },
  }
  const c = colors[color] ?? colors.gray
  return (
    <div className={`${c.bg} rounded-lg p-4 text-center`}>
      <p className={`text-3xl font-bold ${c.text}`}>{count}</p>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
      <p className="text-xs text-gray-400">{pct}%</p>
    </div>
  )
}

function actionIcon(action) {
  const map = {
    PAYROLL_APPROVE:  'bi-check-circle',
    PAYROLL_GENERATE: 'bi-play-circle',
    PAYSLIP_SAVE:     'bi-file-earmark',
    EMPLOYEE_CREATE:  'bi-person-plus',
    EMPLOYEE_UPDATE:  'bi-pencil',
    EMPLOYEE_ARCHIVE: 'bi-archive',
    EMPLOYEE_IMPORT:  'bi-upload',
    DEPARTMENT_ASSIGN:'bi-building',
  }
  return map[action] ?? 'bi-dot'
}