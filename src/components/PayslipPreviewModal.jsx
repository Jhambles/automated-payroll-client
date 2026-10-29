import { useEffect, useState } from 'react'
import { getPayslip } from '../services/payrollService'

export default function PayslipPreviewModal({ employeeId, weekStart, weekEnd, onClose, onViewFull }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getPayslip(employeeId, weekStart, weekEnd)
      .then(res => { if (!cancelled) setData(res.data) })
      .catch(err => { if (!cancelled) setError(err.response?.data?.message || 'Failed to load payslip.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [employeeId, weekStart, weekEnd])

  const statusBadge = status => ({
    APPROVED: 'bg-green-100 text-green-700',
    GENERATED: 'bg-yellow-100 text-yellow-700',
    PENDING: 'bg-gray-100 text-gray-500'
  }[status] ?? 'bg-gray-100 text-gray-500')

  const money = n => `₱${Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  const needsReviewCount = data?.attendanceList?.filter(a => a.needsReview).length ?? 0

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h5 className="font-semibold text-gray-800 text-lg">Payslip Preview</h5>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        <div className="px-6 py-5 overflow-y-auto">
          {loading && <div className="text-center text-gray-400 py-10">Loading...</div>}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">{error}</div>
          )}

          {data && !loading && (
            <>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p className="font-semibold text-gray-800">{data.employeeName}</p>
                  <p className="text-xs text-gray-400">{data.position} • {data.department}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{data.weekStart} — {data.weekEnd}</p>
                </div>
                <span className={`px-2 py-1 rounded text-xs font-semibold ${statusBadge(data.status)}`}>
                  {data.status}
                </span>
              </div>

              {needsReviewCount > 0 && (
                <div className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-yellow-700 bg-yellow-100 px-2.5 py-1 rounded-full">
                  <i className="bi bi-exclamation-triangle-fill"></i>
                  {needsReviewCount} attendance day{needsReviewCount > 1 ? 's' : ''} still need review
                </div>
              )}

              <div className="bg-gray-50 rounded-lg p-4 mb-4">
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="text-gray-500">Basic Pay</span>
                  <span className="font-medium text-gray-800">{money(data.basicPay)}</span>
                </div>
                {data.earnings?.map((e, i) => (
                  <div key={`e${i}`} className="flex justify-between text-sm mb-1.5">
                    <span className="text-gray-500">{e.name}</span>
                    <span className="font-medium text-green-600">+{money(e.amount)}</span>
                  </div>
                ))}
                {data.deductions?.map((d, i) => (
                  <div key={`d${i}`} className="flex justify-between text-sm mb-1.5">
                    <span className="text-gray-500">{d.name}</span>
                    <span className="font-medium text-red-500">-{money(d.amount)}</span>
                  </div>
                ))}
                <div className="border-t border-gray-200 mt-2 pt-2 flex justify-between text-sm">
                  <span className="text-gray-500">Gross Pay</span>
                  <span className="font-medium text-gray-800">{money(data.grossPay)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Total Deductions</span>
                  <span className="font-medium text-red-500">-{money(data.totalDeductions)}</span>
                </div>
                <div className="border-t border-gray-200 mt-2 pt-2 flex justify-between">
                  <span className="font-semibold text-gray-800">Net Pay</span>
                  <span className="font-bold text-blue-600 text-lg">{money(data.netPay)}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center mb-2">
                <div className="bg-gray-50 rounded-lg py-2">
                  <p className="text-lg font-semibold text-gray-800">
                    {data.attendanceList?.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length ?? 0}
                  </p>
                  <p className="text-xs text-gray-400">Days Present</p>
                </div>
                <div className="bg-gray-50 rounded-lg py-2">
                  <p className="text-lg font-semibold text-gray-800">
                    {data.attendanceList?.reduce((s, a) => s + (parseFloat(a.overtimeHours) || 0), 0).toFixed(1) ?? '0'}
                  </p>
                  <p className="text-xs text-gray-400">OT Hours</p>
                </div>
                <div className="bg-gray-50 rounded-lg py-2">
                  <p className="text-lg font-semibold text-gray-800">
                    {data.attendanceList?.filter(a => a.status === 'ABSENT').length ?? 0}
                  </p>
                  <p className="text-xs text-gray-400">Absences</p>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t">
          <button onClick={onClose}
            className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Close</button>
          <button onClick={onViewFull}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">
            View Full Payslip
          </button>
        </div>
      </div>
    </div>
  )
}