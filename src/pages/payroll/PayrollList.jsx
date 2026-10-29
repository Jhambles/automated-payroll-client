import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import Layout from '../../components/Layout'
import {
  getPayrollEmployees,
  generatePayroll,
  approvePayroll,
  deletePayroll
} from '../../services/payrollService'
import { getUser } from '../../services/authService'
import { getDepartments } from '../../services/departmentService'
import { getPositions } from '../../services/positionService'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'
import PayslipPreviewModal from '../../components/PayslipPreviewModal'

const toYMD = d => {
  if (!d) return undefined
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function PayrollList() {

  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)

  const [selected, setSelected] = useState([])
  const [search, setSearch] = useState('')

  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const [refresh, setRefresh] = useState(0)

  const [filterStatuses, setFilterStatuses] = useState([])
  const [filterDeptIds, setFilterDeptIds] = useState([])
  const [filterPositionIds, setFilterPositionIds] = useState([])

  const [allDepartments, setAllDepartments] = useState([])
  const [allPositions, setAllPositions] = useState([])

  const [dateRange, setDateRange] = useState([
    new Date(getDefaultWeek().weekStart), new Date(getDefaultWeek().weekEnd)
  ])
  const [rangeStart, rangeEnd] = dateRange

  // Delete-payroll flow — SuperAdmin only, mirrors the Payslip page's
  // confirmation modal. Deleting an APPROVED payroll requires a reason
  // (enforced server-side too).
  const [deleteTarget, setDeleteTarget] = useState(null) // { payrollId, name, status }
  const [deleteReason, setDeleteReason] = useState('')
  const [deleting, setDeleting] = useState(false)

  // Quick-look preview — only meaningful once a payroll is actually
  // GENERATED or APPROVED; a PENDING row has no computed pay to check yet.
  const [previewTarget, setPreviewTarget] = useState(null) // { employeeId }

  const navigate = useNavigate()
  const user = getUser()
  const isSuperAdmin = user?.systemRole === 'SUPER_ADMIN'
  const isEmployee = user?.systemRole === 'EMPLOYEE'

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const res = await getPayrollEmployees(toYMD(rangeStart), toYMD(rangeEnd))
        if (!cancelled) setEmployees(res.data)
      } catch (err) {
        console.error(err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [refresh, rangeStart, rangeEnd])

  useEffect(() => {
    if (isEmployee) return
    getDepartments().then(r => setAllDepartments(r.data)).catch(console.error)
    getPositions().then(r => setAllPositions(r.data)).catch(console.error)
  }, [isEmployee])

  const handleDateChange = update => setDateRange(update)

  const filtered = employees.filter(e => {
    const matchSearch = `${e.firstName} ${e.lastName} ${e.employeeId}`
      .toLowerCase().includes(search.toLowerCase())
    const matchStatus = filterStatuses.length === 0 || filterStatuses.includes(e.payrollStatus)
    const matchDept = filterDeptIds.length === 0 ||
      filterDeptIds.includes(e.position?.department?.departmentId)
    const matchPosition = filterPositionIds.length === 0 ||
      filterPositionIds.includes(e.position?.positionId)
    return matchSearch && matchStatus && matchDept && matchPosition
  })

  const toggleSelect = id => setSelected(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const toggleAll = () => setSelected(
    selected.length === filtered.length ? [] : filtered.map(e => e.employeeId))

  const handleAction = async () => {
    if (selected.length === 0) { setError('Select at least one employee.'); return }
    setError('')
    try {
      const ws = toYMD(rangeStart)
      const we = toYMD(rangeEnd)
      if (isSuperAdmin) {
        await approvePayroll(selected, ws, we)
        setSuccess(`${selected.length} payroll(s) approved.`)
      } else {
        await generatePayroll(selected, ws, we)
        setSuccess(`${selected.length} payroll(s) generated.`)
      }
      setSelected([])
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed.')
    }
  }

  const openDeleteConfirm = emp => {
    setDeleteReason('')
    setDeleteTarget({
      payrollId: emp.payrollId,
      name: `${emp.firstName} ${emp.lastName}`,
      status: emp.payrollStatus
    })
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    if (deleteTarget.status === 'APPROVED' && !deleteReason.trim()) {
      setError('A reason is required to delete an approved payroll.')
      return
    }
    setDeleting(true)
    setError('')
    try {
      await deletePayroll(deleteTarget.payrollId, deleteReason.trim() || undefined)
      setSuccess('Payroll deleted.')
      setDeleteTarget(null)
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete payroll.')
    } finally {
      setDeleting(false)
    }
  }

  const statusBadge = status => ({
    APPROVED: 'bg-green-100 text-green-700',
    GENERATED: 'bg-yellow-100 text-yellow-700',
    PENDING: 'bg-gray-100 text-gray-500'
  }[status] ?? 'bg-gray-100 text-gray-500')

  const employeeIdParam = filtered.map(e => e.employeeId).join(',')

  const goToPayslip = empId => navigate(
    `/payroll/payslip/${empId}?weekStart=${toYMD(rangeStart)}&weekEnd=${toYMD(rangeEnd)}&employeeIds=${employeeIdParam}`
  )

  if (isEmployee) {
    return (
      <Layout>
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-semibold text-blue-600">My Paychecks</h2>
        </div>

        <div className="mb-4 flex gap-3 flex-wrap items-center">
          <DatePicker selectsRange startDate={rangeStart} endDate={rangeEnd}
            onChange={handleDateChange} dateFormat="yyyy-MM-dd"
            placeholderText="Select date range"
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 w-64" />
          <MultiSelectDropdown
            label="Status"
            options={[
              { value: 'PENDING', label: 'Pending' },
              { value: 'GENERATED', label: 'Generated' },
              { value: 'APPROVED', label: 'Approved' }
            ]}
            selected={filterStatuses}
            onChange={setFilterStatuses}
            getKey={o => o.value}
            getLabel={o => o.label}
          />
          <span className="text-xs text-gray-400 ml-auto">
            {filtered.length} record{filtered.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
          {loading ? (
            <div className="text-center text-gray-400 py-12">Loading...</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-blue-600 text-white">
                <tr>
                  <th className="px-6 py-3 text-center">Period</th>
                  <th className="px-6 py-3 text-center">Status</th>
                  <th className="px-6 py-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(emp => (
                  <tr key={emp.employeeId} className="border-t border-gray-100">
                    <td className="px-6 py-3 text-center">
                      {toYMD(rangeStart)} — {toYMD(rangeEnd)}
                    </td>
                    <td className="px-6 py-3 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${statusBadge(emp.payrollStatus)}`}>
                        {emp.payrollStatus || 'PENDING'}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {(emp.payrollStatus === 'GENERATED' || emp.payrollStatus === 'APPROVED') && (
                          <button onClick={() => setPreviewTarget({ employeeId: emp.employeeId })}
                            title="Quick preview"
                            className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-xs px-2 py-1.5 rounded-lg">
                            <i className="bi bi-eye"></i>
                          </button>
                        )}
                        <button onClick={() => goToPayslip(emp.employeeId)}
                          className="bg-blue-600 text-white text-xs px-3 py-1.5 rounded-lg">
                          View Payslip
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && !loading && (
                  <tr><td colSpan={3} className="text-center text-gray-400 italic py-10">
                    No records found for this period.
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {previewTarget && (
          <PayslipPreviewModal
            employeeId={previewTarget.employeeId}
            weekStart={toYMD(rangeStart)}
            weekEnd={toYMD(rangeEnd)}
            onClose={() => setPreviewTarget(null)}
            onViewFull={() => { const id = previewTarget.employeeId; setPreviewTarget(null); goToPayslip(id) }}
          />
        )}
      </Layout>
    )
  }

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">Payroll</h2>
        {selected.length > 0 && (
          <button onClick={handleAction}
            className={`text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition
              ${isSuperAdmin ? 'bg-green-600 hover:bg-green-700' : 'bg-yellow-500 hover:bg-yellow-600'}`}>
            <i className={`bi ${isSuperAdmin ? 'bi-check-circle' : 'bi-play-circle'}`}></i>
            {isSuperAdmin ? `Approve (${selected.length})` : `Generate (${selected.length})`}
          </button>
        )}
      </div>

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          {success}<button onClick={() => setSuccess('')}>✕</button>
        </div>
      )}
      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg flex justify-between">
          {error}<button onClick={() => setError('')}>✕</button>
        </div>
      )}

      <div className="flex gap-3 mb-4 flex-wrap items-center">
        <DatePicker selectsRange startDate={rangeStart} endDate={rangeEnd}
          onChange={handleDateChange} dateFormat="yyyy-MM-dd"
          placeholderText="Select date range"
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 w-64" />

        <div className="relative">
          <i className="bi bi-search absolute left-3 top-2.5 text-gray-400 text-sm"></i>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or ID"
            className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm w-56 focus:outline-none focus:ring-2 focus:ring-blue-300" />
        </div>

        <MultiSelectDropdown
          label="Status"
          options={[
            { value: 'PENDING', label: 'Pending' },
            { value: 'GENERATED', label: 'Generated' },
            { value: 'APPROVED', label: 'Approved' }
          ]}
          selected={filterStatuses}
          onChange={setFilterStatuses}
          getKey={o => o.value}
          getLabel={o => o.label}
        />

        <MultiSelectDropdown
          label="Department"
          options={allDepartments}
          selected={filterDeptIds}
          onChange={ids => { setFilterDeptIds(ids); setFilterPositionIds([]) }}
          getKey={d => d.departmentId}
          getLabel={d => d.name}
        />

        <MultiSelectDropdown
          label="Position"
          options={allPositions.filter(p =>
            filterDeptIds.length === 0 || filterDeptIds.includes(p.department?.departmentId))}
          selected={filterPositionIds}
          onChange={setFilterPositionIds}
          getKey={p => p.positionId}
          getLabel={p => p.title}
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm min-w-max">
            <thead className="bg-blue-600 text-white">
              <tr>
                <th className="px-4 py-3">
                  <input type="checkbox"
                    checked={selected.length === filtered.length && filtered.length > 0}
                    onChange={toggleAll} className="w-4 h-4" />
                </th>
                <th className="px-4 py-3">
                <div className="mx-auto w-64 text-left pl-12">Employee</div></th>
                <th className="px-4 py-3 text-center">Position</th>
                <th className="px-4 py-3 text-center">Department</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(emp => (
                <tr key={emp.employeeId} className="border-t border-gray-100 hover:bg-blue-50">
                  <td className="px-4 py-3 text-center">
                    <input type="checkbox" checked={selected.includes(emp.employeeId)}
                      onChange={() => toggleSelect(emp.employeeId)} className="w-4 h-4" />
                  </td>
                                  <td className="px-4 py-3">
                        <div className="mx-auto w-64 flex items-center gap-3 text-left">
                          <div className="w-9 h-9 shrink-0 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-bold">
                            {emp.firstName?.[0]}{emp.lastName?.[0]}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-gray-800 truncate">{emp.firstName} {emp.lastName}</p>
                            <p className="text-xs text-gray-400 truncate">{emp.email}</p>
                          </div>
                        </div>
                      </td>
                  <td className="px-4 py-3 text-center">{emp.position?.title || '—'}</td>
                  <td className="px-4 py-3 text-center">{emp.position?.department?.name || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${statusBadge(emp.payrollStatus)}`}>
                      {emp.payrollStatus || 'PENDING'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-2">
                      {(emp.payrollStatus === 'GENERATED' || emp.payrollStatus === 'APPROVED') && (
                        <button onClick={() => setPreviewTarget({ employeeId: emp.employeeId })}
                          title="Quick preview"
                          className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-xs px-2 py-1.5 rounded-lg">
                          <i className="bi bi-eye"></i>
                        </button>
                      )}
                      <button onClick={() => goToPayslip(emp.employeeId)}
                        className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded-lg">
                        Payslip
                      </button>
                      {isSuperAdmin && emp.payrollId > 0 && (
                        <button onClick={() => openDeleteConfirm(emp)}
                          title="Delete this payroll"
                          className="border border-red-600 text-red-600 hover:bg-red-50 text-xs px-2 py-1.5 rounded-lg">
                          <i className="bi bi-trash"></i>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="text-center text-gray-400 italic py-10">
                  No employees found for this period.
                </td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg flex items-center gap-2">
                <i className="bi bi-trash text-red-500"></i> Delete Payroll
              </h5>
              <button onClick={() => setDeleteTarget(null)} disabled={deleting}
                className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="px-6 py-5 space-y-3 text-sm text-gray-700">
              <p>
                This will remove the {deleteTarget.status === 'APPROVED' ? 'approved' : 'generated'} payroll for{' '}
                <strong>{deleteTarget.name}</strong> for the currently selected period.
                The record is soft-deleted — kept for audit purposes but no longer counted anywhere.
              </p>
              {deleteTarget.status === 'APPROVED' && (
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    Reason <span className="text-red-500">*required</span>
                  </label>
                  <textarea value={deleteReason} onChange={e => setDeleteReason(e.target.value)}
                    placeholder="Why is this approved payroll being deleted?"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-300"
                    rows={3} />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t">
              <button onClick={() => setDeleteTarget(null)} disabled={deleting}
                className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                Cancel
              </button>
              <button onClick={handleConfirmDelete} disabled={deleting}
                className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium">
                {deleting ? 'Deleting…' : 'Delete Payroll'}
              </button>
            </div>
          </div>
        </div>
      )}
      {previewTarget && (
        <PayslipPreviewModal
          employeeId={previewTarget.employeeId}
          weekStart={toYMD(rangeStart)}
          weekEnd={toYMD(rangeEnd)}
          onClose={() => setPreviewTarget(null)}
          onViewFull={() => { const id = previewTarget.employeeId; setPreviewTarget(null); goToPayslip(id) }}
        />
      )}
    </Layout>
  )
}

function getDefaultWeek() {
  const today = new Date()
  const day = today.getDay()
  const daysToWed = (day - 3 + 7) % 7
  const wed = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysToWed)
  const tue = new Date(wed.getFullYear(), wed.getMonth(), wed.getDate() + 6)
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  return { weekStart: fmt(wed), weekEnd: fmt(tue) }
}