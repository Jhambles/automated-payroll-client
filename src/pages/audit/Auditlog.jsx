import { useEffect, useState } from 'react'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import Layout from '../../components/Layout'
import { getAuditLogs, getAuditActions } from '../../services/auditService'

const PAGE_SIZE = 50

const ACTION_COLORS = {
  PAYROLL_APPROVE: 'bg-green-100 text-green-700',
  PAYROLL_GENERATE: 'bg-yellow-100 text-yellow-700',
  PAYSLIP_SAVE: 'bg-blue-100 text-blue-700',
  EMPLOYEE_CREATE: 'bg-emerald-100 text-emerald-700',
  EMPLOYEE_UPDATE: 'bg-orange-100 text-orange-700',
  EMPLOYEE_ARCHIVE: 'bg-red-100 text-red-600',
  EMPLOYEE_IMPORT: 'bg-purple-100 text-purple-700',
  DEPARTMENT_ASSIGN: 'bg-teal-100 text-teal-700',
}

export default function AuditLog() {
  const today = new Date()
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)

  const [logs, setLogs] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [actions, setActions] = useState([])
  const [page, setPage] = useState(1)

  // Filters
  const [dateRange, setDateRange] = useState([firstOfMonth, today])
  const [startDate, endDate] = dateRange
  const [filterAction, setFilterAction] = useState('')

  const toYMD = d => d?.toISOString().split('T')[0]

  // Load action list once
  useEffect(() => {
    getAuditActions()
      .then(r => setActions(r.data))
      .catch(console.error)
  }, [])

  // Load logs whenever filters/page change
  useEffect(() => {
    if (!startDate || !endDate) return

    const loadLogs = async () => {
      setLoading(true)

      try {
        const res = await getAuditLogs({
          from: toYMD(startDate),
          to: toYMD(endDate),
          action: filterAction || undefined,
          page,
          pageSize: PAGE_SIZE,
        })

        setLogs(res.data.logs)
        setTotal(res.data.total)
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }

    loadLogs()
  }, [page, filterAction, startDate, endDate])

  const handleDateChange = update => {
    setDateRange(update)

    if (update[0] && update[1]) {
      setPage(1)
    }
  }

  const handleReset = () => {
    setFilterAction('')
    setDateRange([firstOfMonth, today])
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const actionBadge = action => {
    const cls = ACTION_COLORS[action] ?? 'bg-gray-100 text-gray-600'

    return (
      <span
        className={`px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${cls}`}
      >
        {action}
      </span>
    )
  }

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-semibold text-blue-600">
            Audit Log
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            {total} total records
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-2">
          <i className="bi bi-calendar3 text-gray-400"></i>

          <DatePicker
            selectsRange
            startDate={startDate}
            endDate={endDate}
            onChange={handleDateChange}
            dateFormat="yyyy-MM-dd"
            placeholderText="Select date range"
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 w-60"
          />
        </div>

        <select
          value={filterAction}
          onChange={e => {
            setFilterAction(e.target.value)
            setPage(1)
          }}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
        >
          <option value="">All Actions</option>

          {actions.map(action => (
            <option key={action} value={action}>
              {action}
            </option>
          ))}
        </select>

        <button
          onClick={handleReset}
          className="border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm font-medium px-4 py-2 rounded-lg transition"
        >
          Reset
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="text-center text-gray-400 py-12">
            Loading...
          </div>
        ) : (
          <table className="w-full text-sm min-w-max">
            <thead className="bg-blue-600 text-white">
              <tr>
                {[
                  'Date & Time',
                  'User',
                  'Role',
                  'Action',
                  'Details',
                  'IP Address',
                ].map(h => (
                  <th
                    key={h}
                    className="px-4 py-3 text-center font-semibold whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {logs.map((log, i) => (
                <tr
                  key={log.logId}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${
                    i % 2 === 1 ? 'bg-gray-50' : 'bg-white'
                  }`}
                >
                  <td className="px-4 py-3 text-center text-xs text-gray-500 whitespace-nowrap">
                    {log.createdAt}
                  </td>

                  <td className="px-4 py-3 text-center font-medium whitespace-nowrap">
                    {log.userName}
                  </td>

                  <td className="px-4 py-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        log.userRole === 'SUPER_ADMIN'
                          ? 'bg-purple-100 text-purple-700'
                          : log.userRole === 'CLERK'
                          ? 'bg-blue-100 text-blue-700'
                          : log.userRole === 'SITE_ADMIN'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {log.userRole}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-center">
                    {actionBadge(log.action)}
                  </td>

                  <td className="px-4 py-3 text-left max-w-sm">
                    <p
                      className="text-xs text-gray-600 truncate"
                      title={log.details}
                    >
                      {log.details}
                    </p>
                  </td>

                  <td className="px-4 py-3 text-center text-xs text-gray-400 whitespace-nowrap font-mono">
                    {log.ipAddress ?? '—'}
                  </td>
                </tr>
              ))}

              {logs.length === 0 && !loading && (
                <tr>
                  <td
                    colSpan={6}
                    className="text-center text-gray-400 italic py-10"
                  >
                    No audit log entries found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-6">
          <button
            onClick={() => setPage(page - 1)}
            disabled={page === 1}
            className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50"
          >
            Previous
          </button>

          {[...Array(Math.min(totalPages, 7))].map((_, i) => {
            const p = i + 1

            return (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                  page === p
                    ? 'bg-blue-600 text-white'
                    : 'border hover:bg-gray-50'
                }`}
              >
                {p}
              </button>
            )
          })}

          {totalPages > 7 && (
            <span className="text-gray-400 text-sm">
              ... {totalPages}
            </span>
          )}

          <button
            onClick={() => setPage(page + 1)}
            disabled={page === totalPages}
            className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </Layout>
  )
}