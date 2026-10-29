import { useEffect, useState } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import Layout from '../../components/Layout'
import ReviewCell from '../../components/ReviewCell'
import { getPayslip, savePayslip, deletePayroll } from '../../services/payrollService'
import { getEarnings, getDeductions } from '../../services/settingsService'
import { getUser } from '../../services/authService'

const toYMD = d => {
  if (!d) return undefined
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function PayslipPage() {
  const { employeeId }          = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate                = useNavigate()
  const user                    = getUser()
  const isSuperAdmin            = user?.systemRole === 'SUPER_ADMIN'
  const isEmployeeRole          = user?.systemRole === 'EMPLOYEE'

  const initWeekStart = searchParams.get('weekStart') || getDefaultWeek().weekStart
  const initWeekEnd   = searchParams.get('weekEnd')   || getDefaultWeek().weekEnd

  const employeeIdList = (searchParams.get('employeeIds') || '').split(',').filter(Boolean)
  const currentIdx = employeeIdList.indexOf(employeeId)
  const nextEmployeeId = currentIdx >= 0 && currentIdx < employeeIdList.length - 1
    ? employeeIdList[currentIdx + 1] : null
  const prevEmployeeId = currentIdx > 0 ? employeeIdList[currentIdx - 1] : null

  const [dateRange, setDateRange] = useState([new Date(initWeekStart), new Date(initWeekEnd)])
  const [rangeStart, rangeEnd] = dateRange

  const [data, setData]         = useState(null)
  const [loading, setLoading]   = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [earnings, setEarnings] = useState([])
  const [deductions, setDeductions] = useState([])
  const [basicPay, setBasicPay] = useState(0)
  const [remarks, setRemarks]   = useState('')
  const [success, setSuccess]   = useState('')
  const [error, setError]       = useState('')

  const [snapshot, setSnapshot] = useState(null)

  const [earningCatalog, setEarningCatalog]     = useState([])
  const [deductionCatalog, setDeductionCatalog] = useState([])
  const [showAddPicker, setShowAddPicker]       = useState(null)

  const [overlapInfo, setOverlapInfo] = useState(null)
  const [confirmingOverlap, setConfirmingOverlap] = useState(false)

  // Delete-payroll flow — SuperAdmin only. Deleting an APPROVED payroll
  // requires a typed reason (enforced server-side too); GENERATED does not.
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteReason, setDeleteReason] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    getEarnings().then(r => setEarningCatalog(r.data)).catch(console.error)
    getDeductions().then(r => setDeductionCatalog(r.data)).catch(console.error)
  }, [])

  const loadPayslip = async (isCancelled = () => false) => {
    if (!rangeStart || !rangeEnd) return
    setLoading(true)
    try {
      const res = await getPayslip(employeeId, toYMD(rangeStart), toYMD(rangeEnd))
      if (isCancelled()) return
      setData(res.data)
      setBasicPay(res.data.basicPay)
      setEarnings(res.data.earnings.map(e => ({ ...e })))
      setDeductions(res.data.deductions.map(d => ({ ...d })))
      setRemarks(res.data.remarks || '')
      setSnapshot({
        basicPay: res.data.basicPay,
        earnings: res.data.earnings.map(e => ({ ...e })),
        deductions: res.data.deductions.map(d => ({ ...d })),
        remarks: res.data.remarks || ''
      })
      setEditMode(false)
    } catch (err) { console.error(err) }
    finally { if (!isCancelled()) setLoading(false) }
  }

  useEffect(() => {
    let cancelled = false
    // Deferred via a microtask rather than called directly: loadPayslip's
    // first statement is setLoading(true), which would otherwise execute
    // synchronously within this effect's own call stack (before any await)
    // and trip react-hooks/set-state-in-effect. Deferring one microtask is
    // imperceptible to the user but keeps the state update out of the
    // effect's synchronous body.
    Promise.resolve().then(() => loadPayslip(() => cancelled))
    return () => { cancelled = true }
  }, [employeeId, rangeStart, rangeEnd])

  const handleDateChange = update => {
    setDateRange(update)
    const [start, end] = update
    if (start && end) {
      const params = new URLSearchParams(searchParams)
      params.set('weekStart', toYMD(start))
      params.set('weekEnd', toYMD(end))
      setSearchParams(params)
    }
  }

  const grossPay        = basicPay + earnings.reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const totalDeductions = deductions.reduce((s, d) => s + (Number(d.amount) || 0), 0)
  const netPay          = grossPay - totalDeductions

  const addFromCatalog = (type, setting) => {
    const line = { settingId: setting.id, name: setting.name, amount: setting.value ?? 0, type }
    if (type === 'EARNING') setEarnings(es => [...es, line])
    else setDeductions(ds => [...ds, line])
    setShowAddPicker(null)
  }

  const addCustomLine = (type, name, amount) => {
    if (!name.trim()) return
    const line = { settingId: 0, name: name.trim(), amount: Number(amount) || 0, type }
    if (type === 'EARNING') setEarnings(es => [...es, line])
    else setDeductions(ds => [...ds, line])
    setShowAddPicker(null)
  }

  const removeEarning   = idx => setEarnings(es => es.filter((_, i) => i !== idx))
  const removeDeduction = idx => setDeductions(ds => ds.filter((_, i) => i !== idx))

  const handleSave = async (allowOverlap = false, { silent = false } = {}) => {
    setError('')
    try {
      const res = await savePayslip(employeeId, {
        weekStart: toYMD(rangeStart), weekEnd: toYMD(rangeEnd), basicPay,
        earnings:   earnings.map(e => ({ ...e, amount: Number(e.amount) })),
        deductions: deductions.map(d => ({ ...d, amount: Number(d.amount) })),
        remarks,
        allowOverlap,
      })
      setData(res.data)
      setSnapshot({
        basicPay,
        earnings: earnings.map(e => ({ ...e })),
        deductions: deductions.map(d => ({ ...d })),
        remarks
      })
      if (!silent) {
        setSuccess(isSuperAdmin ? 'Payslip approved!' : 'Payslip generated!')
      }
      setOverlapInfo(null)
      return true
    } catch (err) {
      if (err.response?.status === 409 && err.response?.data?.code === 'PAYSLIP_OVERLAP') {
        setOverlapInfo(err.response.data)
        return false
      }
      setError(err.response?.data?.message || 'Failed to save.')
      return false
    } finally {
      setConfirmingOverlap(false)
    }
  }

  const handleConfirmOverlap = () => {
    setConfirmingOverlap(true)
    handleSave(true)
  }

  const handleSaveChanges = async () => {
    await handleSave(false)
  }

  const handleCancelEdit = () => {
    if (snapshot) {
      setBasicPay(snapshot.basicPay)
      setEarnings(snapshot.earnings.map(e => ({ ...e })))
      setDeductions(snapshot.deductions.map(d => ({ ...d })))
      setRemarks(snapshot.remarks)
    }
    setEditMode(false)
  }

  const hasUnsavedChanges = () => {
    if (!snapshot) return false
    return JSON.stringify({ basicPay, earnings, deductions, remarks }) !==
           JSON.stringify(snapshot)
  }

  const goToEmployee = empId => {
    if (editMode && hasUnsavedChanges() &&
        !window.confirm('You have unsaved changes. Discard and continue?')) return
    navigate(`/payroll/payslip/${empId}?weekStart=${toYMD(rangeStart)}&weekEnd=${toYMD(rangeEnd)}&employeeIds=${employeeIdList.join(',')}`)
  }

  // Delete the currently-saved payroll record. Requires a reason if the
  // payroll was APPROVED (the backend enforces this too, so this is a
  // convenience check, not the source of truth).
  const handleDeletePayroll = async () => {
    if (!data?.payrollId) return
    if (data.status === 'APPROVED' && !deleteReason.trim()) {
      setError('A reason is required to delete an approved payroll.')
      return
    }
    setDeleting(true)
    setError('')
    try {
      await deletePayroll(data.payrollId, deleteReason.trim() || undefined)
      // The saved record is gone — nothing left to view here, so go back to the list.
      navigate('/payroll')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete payroll.')
      setDeleting(false)
    }
  }

  const handleExportPDF = () => {
    if (!data) return
    const doc = new jsPDF()
    doc.setFontSize(16)
    doc.text('PAYSLIP', 14, 20)
    doc.setFontSize(10)
    doc.text(`Employee: ${data.employeeName}`, 14, 30)
    doc.text(`Position: ${data.position}`, 14, 36)
    doc.text(`Department: ${data.department}`, 14, 42)
    doc.text(`Period: ${data.weekStart} to ${data.weekEnd}`, 14, 48)
    doc.text(`Hourly Rate: ₱${data.hourlyRate?.toFixed(2)}`, 14, 54)

    autoTable(doc, {
      startY: 62,
      head: [['Date', 'Morning In', 'Morning Out', 'Afternoon In', 'Afternoon Out', 'Reg Hrs', 'OT Hrs', 'Total Hrs', 'Status']],
      body: data.attendanceList.map(a => [
        a.logDate, a.morningIn ?? '—', a.morningOut ?? '—',
        a.afternoonIn ?? '—', a.afternoonOut ?? '—',
        a.regularHours, a.overtimeHours, a.totalHours, a.status
      ]),
      headStyles: { fillColor: [37, 99, 235] },
      styles: { fontSize: 7, halign: 'center' }
    })

    const y = doc.lastAutoTable.finalY + 10
    autoTable(doc, {
      startY: y,
      head: [['Earnings', 'Amount', 'Deductions', 'Amount']],
      body: [
        ['Basic Pay', `₱${basicPay.toFixed(2)}`, deductions[0]?.name ?? '—', `₱${Number(deductions[0]?.amount ?? 0).toFixed(2)}`],
        ...earnings.map((e, i) => [
          e.name, `₱${Number(e.amount).toFixed(2)}`,
          deductions[i + 1]?.name ?? '—',
          deductions[i + 1] ? `₱${Number(deductions[i + 1].amount).toFixed(2)}` : '—'
        ]),
        ['Gross Pay', `₱${grossPay.toFixed(2)}`, 'Total Deductions', `₱${totalDeductions.toFixed(2)}`],
        [{ content: `Net Pay: ₱${netPay.toFixed(2)}`, colSpan: 4, styles: { fontStyle: 'bold', halign: 'center', fillColor: [220, 252, 231] } }]
      ],
      headStyles: { fillColor: [37, 99, 235] },
      styles: { fontSize: 8 }
    })

    if (remarks) {
      const ry = doc.lastAutoTable.finalY + 10
      doc.setFontSize(9)
      doc.text('Remarks:', 14, ry)
      doc.setFontSize(8)
      doc.text(doc.splitTextToSize(remarks, 180), 14, ry + 6)
    }

    doc.save(`payslip_${data.employeeName}_${data.weekStart}.pdf`)
  }

  const statusBadge = status => {
    const map = { PRESENT: 'bg-green-100 text-green-700', LATE: 'bg-blue-100 text-blue-700',
      HALFDAY: 'bg-yellow-100 text-yellow-700', ABSENT: 'bg-red-100 text-red-600' }
    return map[status] ?? 'bg-gray-100 text-gray-500'
  }

  if (loading && !data) return <Layout><div className="text-center text-gray-400 py-20">Loading payslip...</div></Layout>
  if (!data)   return <Layout><div className="text-center text-red-500 py-20">Failed to load payslip.</div></Layout>

  const periodDiffersFromSelection =
    data.weekStart !== toYMD(rangeStart) || data.weekEnd !== toYMD(rangeEnd)

  const totalRegularHrs = data.attendanceList.reduce((s, a) => s + (parseFloat(a.regularHours) || 0), 0)
  const totalOtHrs      = data.attendanceList.reduce((s, a) => s + (parseFloat(a.overtimeHours) || 0), 0)
  const totalHrsSum     = data.attendanceList.reduce((s, a) => s + (parseFloat(a.totalHours) || 0), 0)
  const fmtTotal         = n => (n % 1 === 0 ? n : n.toFixed(1))

  const canDelete = isSuperAdmin && data.payrollId > 0 && data.status !== 'PENDING'

  return (
    <Layout>
      <div className="flex items-center gap-4 mb-4 flex-wrap">
        <button onClick={() => {
            if (editMode && hasUnsavedChanges() && !window.confirm('You have unsaved changes. Discard and continue?')) return
            navigate('/payroll')
          }}
          className="border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm px-3 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-arrow-left"></i> Back
        </button>
        <h2 className="text-2xl font-semibold text-blue-600">
          Payslip — {data.employeeName}
        </h2>
        <div className="ml-auto flex items-center gap-2">
          <i className="bi bi-calendar3 text-gray-400"></i>
          <DatePicker selectsRange startDate={rangeStart} endDate={rangeEnd}
            onChange={handleDateChange} dateFormat="yyyy-MM-dd"
            placeholderText="Select date range"
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 w-64" />
          <button onClick={handleExportPDF}
            className="border border-red-500 text-red-500 hover:bg-red-50 text-sm px-3 py-2 rounded-lg transition">
            <i className="bi bi-file-earmark-pdf"></i> PDF
          </button>
          {canDelete && (
            <button onClick={() => setShowDeleteConfirm(true)}
              className="border border-red-600 text-red-600 hover:bg-red-50 text-sm px-3 py-2 rounded-lg transition">
              <i className="bi bi-trash"></i> Delete Payroll
            </button>
          )}
        </div>
      </div>

      {periodDiffersFromSelection && (
        <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4 flex items-center gap-1.5">
          <i className="bi bi-info-circle"></i>
          Showing the full pay period containing your selection: <strong className="ml-1">{data.weekStart} – {data.weekEnd}</strong>
          {data.payPeriodType === 'MONTHLY' && ' (semi-monthly cutoff)'}
        </p>
      )}

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          {success} <button onClick={() => setSuccess('')}>✕</button>
        </div>
      )}
      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg flex justify-between">
          {error} <button onClick={() => setError('')}>✕</button>
        </div>
      )}

      {loading && (
        <div className="text-center text-gray-400 text-sm mb-4">Refreshing…</div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 mb-6">
        <div className="grid grid-cols-4 gap-4 text-sm">
          <div><p className="text-gray-400">Employee</p><p className="font-semibold">{data.employeeName}</p></div>
          <div><p className="text-gray-400">Position</p><p className="font-semibold">{data.position}</p></div>
          <div><p className="text-gray-400">Department</p><p className="font-semibold">{data.department}</p></div>
          <div><p className="text-gray-400">Hourly Rate</p><p className="font-semibold">₱{data.hourlyRate?.toFixed(2)}</p></div>
          <div><p className="text-gray-400">Pay Period</p><p className="font-semibold">{data.weekStart} — {data.weekEnd}</p></div>
          <div><p className="text-gray-400">Status</p>
            <span className={`px-2 py-1 rounded text-xs font-semibold
              ${data.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                data.status === 'GENERATED' ? 'bg-yellow-100 text-yellow-700' :
                'bg-gray-100 text-gray-500'}`}>
              {data.status}
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto mb-6">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h3 className="font-semibold text-gray-700">Attendance Summary</h3>
          {data.attendanceList.some(a => a.needsReview) && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-yellow-700 bg-yellow-100 px-2.5 py-1 rounded-full">
              <i className="bi bi-exclamation-triangle-fill"></i>
              {data.attendanceList.filter(a => a.needsReview).length} day
              {data.attendanceList.filter(a => a.needsReview).length > 1 ? 's' : ''} need review — pay figures below use the system's suggestion until confirmed
            </span>
          )}
        </div>
        <table className="w-full text-sm min-w-max">
          <thead className="bg-gray-50">
            <tr>
              {['Date', 'Morning In', 'Morning Out', 'Afternoon In', 'Afternoon Out',
                'Regular Hrs', 'OT Hrs', 'Total Hrs', 'Status'].map(h => (
                <th key={h} className="px-4 py-2 text-center text-xs font-semibold text-gray-600">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.attendanceList.map((a, i) => (
              <tr key={i} className={`border-t ${i % 2 === 1 ? 'bg-gray-50' : ''}`}>
                <td className="px-4 py-2 text-center text-xs">{a.logDate}</td>
                <td className="px-4 py-2 text-center text-xs">{a.morningIn ?? '—'}</td>
                <td className="px-4 py-2 text-center text-xs">{a.morningOut ?? '—'}</td>
                <td className="px-4 py-2 text-center text-xs">{a.afternoonIn ?? '—'}</td>
                <td className="px-4 py-2 text-center text-xs">{a.afternoonOut ?? '—'}</td>
                <td className="px-4 py-2 text-center text-xs font-medium text-green-700">{a.regularHours}</td>
                <td className="px-4 py-2 text-center text-xs font-medium text-orange-600">{a.overtimeHours}</td>
                <td className="px-4 py-2 text-center text-xs font-bold text-blue-700">{a.totalHours}</td>
                <td className="px-4 py-2 text-center">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${statusBadge(a.status)}`}>
                    {a.status ?? '—'}
                  </span>
                  <ReviewCell
                    employeeId={a.employeeNumericId}
                    date={a.logDate}
                    regularHours={a.regularHours}
                    overtimeHours={a.overtimeHours}
                    lateHours={a.lateHours}
                    status={a.status}
                    needsReview={a.needsReview}
                    isReviewed={a.isReviewed}
                    canReview={!isEmployeeRole}
                    onReviewed={() => loadPayslip()}
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-gray-300 bg-gray-50 font-semibold">
              <td colSpan={5} className="px-4 py-2 text-right text-xs text-gray-600">Totals</td>
              <td className="px-4 py-2 text-center text-xs text-green-700">{fmtTotal(totalRegularHrs)}</td>
              <td className="px-4 py-2 text-center text-xs text-orange-600">{fmtTotal(totalOtHrs)}</td>
              <td className="px-4 py-2 text-center text-xs text-blue-700">{fmtTotal(totalHrsSum)}</td>
              <td className="px-4 py-2"></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden mb-6">
        <div className="flex justify-between items-center px-4 py-3 border-b">
          <h3 className="font-semibold text-gray-700">Earnings & Deductions</h3>
          <div className="flex items-center gap-2">
            {editMode ? (
              <>
                <button onClick={handleSaveChanges}
                  className="text-sm px-4 py-1.5 rounded-lg font-medium bg-green-600 hover:bg-green-700 text-white transition">
                  <i className="bi bi-check-circle"></i> Save Changes
                </button>
                <button onClick={handleCancelEdit}
                  className="text-sm px-4 py-1.5 rounded-lg font-medium bg-gray-500 hover:bg-gray-600 text-white transition">
                  <i className="bi bi-x-circle"></i> Cancel
                </button>
              </>
            ) : (
              <button onClick={() => setEditMode(true)}
                className="text-sm px-4 py-1.5 rounded-lg font-medium bg-blue-600 hover:bg-blue-700 text-white transition">
                <i className="bi bi-pencil-square"></i> Enable Edit
              </button>
            )}
          </div>
        </div>

        {editMode && (
          <div className="flex gap-2 px-4 py-3 border-b bg-gray-50">
            <button type="button" onClick={() => setShowAddPicker(showAddPicker === 'EARNING' ? null : 'EARNING')}
              className="text-xs px-3 py-1.5 rounded-lg font-medium bg-green-600 hover:bg-green-700 text-white flex items-center gap-1">
              <i className="bi bi-plus-circle"></i> Add Earning
            </button>
            <button type="button" onClick={() => setShowAddPicker(showAddPicker === 'DEDUCTION' ? null : 'DEDUCTION')}
              className="text-xs px-3 py-1.5 rounded-lg font-medium bg-red-500 hover:bg-red-600 text-white flex items-center gap-1">
              <i className="bi bi-plus-circle"></i> Add Deduction
            </button>
          </div>
        )}

        {showAddPicker && (
          <AddLinePicker
            type={showAddPicker}
            catalog={showAddPicker === 'EARNING' ? earningCatalog : deductionCatalog}
            onPick={setting => addFromCatalog(showAddPicker, setting)}
            onCustom={(name, amount) => addCustomLine(showAddPicker, name, amount)}
            onClose={() => setShowAddPicker(null)}
          />
        )}

        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-center text-xs font-semibold text-gray-600">Earnings</th>
              <th className="px-4 py-2 text-center text-xs font-semibold text-gray-600">Amount</th>
              <th className="px-4 py-2 text-center text-xs font-semibold text-gray-600">Deductions</th>
              <th className="px-4 py-2 text-center text-xs font-semibold text-gray-600">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t">
              <td className="px-4 py-2 text-center">Basic Pay</td>
              <td className="px-4 py-2 text-center">
                <input type="number" step="0.01" value={basicPay}
                  onChange={e => setBasicPay(Number(e.target.value))}
                  readOnly={!editMode}
                  className={`w-32 text-center border rounded px-2 py-1 text-sm
                    ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`} />
              </td>
              <td className="px-4 py-2 text-center">{deductions[0]?.name ?? '—'}</td>
              <td className="px-4 py-2 text-center">
                {deductions[0] && (
                  <div className="flex items-center justify-center gap-1">
                    <input type="number" step="0.01" value={deductions[0].amount}
                      onChange={e => setDeductions(ds => ds.map((d, i) => i === 0 ? { ...d, amount: e.target.value } : d))}
                      readOnly={!editMode}
                      className={`w-28 text-center border rounded px-2 py-1 text-sm
                        ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`} />
                    {editMode && (
                      <button type="button" onClick={() => removeDeduction(0)} className="text-red-400 hover:text-red-600">
                        <i className="bi bi-x-circle"></i>
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>

            {Array.from({ length: Math.max(earnings.length, deductions.length - 1) }).map((_, idx) => (
              <tr key={idx} className="border-t">
                <td className="px-4 py-2 text-center">{earnings[idx]?.name ?? '—'}</td>
                <td className="px-4 py-2 text-center">
                  {earnings[idx] && (
                    <div className="flex items-center justify-center gap-1">
                      <input type="number" step="0.01" value={earnings[idx].amount}
                        onChange={e => setEarnings(es => es.map((en, i) => i === idx ? { ...en, amount: e.target.value } : en))}
                        readOnly={!editMode}
                        className={`w-28 text-center border rounded px-2 py-1 text-sm
                          ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`} />
                      {editMode && (
                        <button type="button" onClick={() => removeEarning(idx)} className="text-red-400 hover:text-red-600">
                          <i className="bi bi-x-circle"></i>
                        </button>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-4 py-2 text-center">{deductions[idx + 1]?.name ?? '—'}</td>
                <td className="px-4 py-2 text-center">
                  {deductions[idx + 1] && (
                    <div className="flex items-center justify-center gap-1">
                      <input type="number" step="0.01" value={deductions[idx + 1].amount}
                        onChange={e => setDeductions(ds => ds.map((d, i) => i === idx + 1 ? { ...d, amount: e.target.value } : d))}
                        readOnly={!editMode}
                        className={`w-28 text-center border rounded px-2 py-1 text-sm
                          ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`} />
                      {editMode && (
                        <button type="button" onClick={() => removeDeduction(idx + 1)} className="text-red-400 hover:text-red-600">
                          <i className="bi bi-x-circle"></i>
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}

            <tr className="border-t bg-gray-50 font-semibold">
              <td className="px-4 py-2 text-center">Gross Pay</td>
              <td className="px-4 py-2 text-center text-green-700">₱{grossPay.toFixed(2)}</td>
              <td className="px-4 py-2 text-center">Total Deductions</td>
              <td className="px-4 py-2 text-center text-red-600">₱{totalDeductions.toFixed(2)}</td>
            </tr>
            <tr className="border-t bg-green-50 font-bold">
              <td colSpan={2} className="px-4 py-3 text-center text-lg">Net Pay</td>
              <td colSpan={2} className="px-4 py-3 text-center text-lg text-green-700">₱{netPay.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>

        <div className="px-4 py-3 border-t bg-gray-50">
          <label className="block text-xs text-gray-500 mb-1">Remarks</label>
          <textarea value={remarks} onChange={e => setRemarks(e.target.value)}
            readOnly={!editMode}
            placeholder="Explain any manual changes made to this payslip…"
            className={`w-full border rounded-lg px-3 py-2 text-sm
              ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`}
            rows={2} />
        </div>
      </div>

      <div className="flex justify-between">
        <div>
          {prevEmployeeId && (
            <button onClick={() => goToEmployee(prevEmployeeId)}
              className="border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition">
              <i className="bi bi-arrow-left"></i> Previous Employee
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={() => handleSave(false)}
            className={`text-white text-sm font-medium px-6 py-2.5 rounded-lg flex items-center gap-2 transition
              ${isSuperAdmin ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
            <i className={`bi ${isSuperAdmin ? 'bi-check-circle' : 'bi-save'}`}></i>
            {isSuperAdmin ? 'Approve' : 'Generate'}
          </button>
          {nextEmployeeId && (
            <button onClick={() => goToEmployee(nextEmployeeId)}
              className="border border-blue-300 text-blue-600 hover:bg-blue-50 text-sm font-medium px-6 py-2.5 rounded-lg flex items-center gap-2 transition">
              Next Employee <i className="bi bi-arrow-right"></i>
            </button>
          )}
        </div>
      </div>

      {overlapInfo && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg flex items-center gap-2">
                <i className="bi bi-exclamation-triangle text-amber-500"></i> Overlapping Pay Period
              </h5>
              <button onClick={() => setOverlapInfo(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="px-6 py-5 space-y-3 text-sm text-gray-700">
              <p>
                The selected range <strong>{overlapInfo.requestedStart} – {overlapInfo.requestedEnd}</strong> overlaps
                an already-saved payslip for this employee covering{' '}
                <strong>{overlapInfo.conflictStart} – {overlapInfo.conflictEnd}</strong>
                {overlapInfo.conflictingPayrollId ? ` (Payroll #${overlapInfo.conflictingPayrollId})` : ''}.
              </p>
              <p className="text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs">
                Saving anyway will remove that overlapping payslip (soft delete) so it can't double-pay
                the employee. This action will be recorded in the audit log.
              </p>
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t">
              <button onClick={() => setOverlapInfo(null)} disabled={confirmingOverlap}
                className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                Cancel
              </button>
              <button onClick={handleConfirmOverlap} disabled={confirmingOverlap}
                className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium">
                {confirmingOverlap ? 'Saving…' : 'Save Anyway'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg flex items-center gap-2">
                <i className="bi bi-trash text-red-500"></i> Delete Payroll
              </h5>
              <button onClick={() => setShowDeleteConfirm(false)} disabled={deleting}
                className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="px-6 py-5 space-y-3 text-sm text-gray-700">
              <p>
                This will remove the {data.status === 'APPROVED' ? 'approved' : 'generated'} payroll for{' '}
                <strong>{data.employeeName}</strong> covering <strong>{data.weekStart} – {data.weekEnd}</strong>.
                The record is soft-deleted — kept for audit purposes but no longer counted anywhere.
              </p>
              {data.status === 'APPROVED' && (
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
              <button onClick={() => setShowDeleteConfirm(false)} disabled={deleting}
                className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                Cancel
              </button>
              <button onClick={handleDeletePayroll} disabled={deleting}
                className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium">
                {deleting ? 'Deleting…' : 'Delete Payroll'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}

function AddLinePicker({ type, catalog, onPick, onCustom, onClose }) {
  const [mode, setMode] = useState('catalog')
  const [customName, setCustomName] = useState('')
  const [customAmount, setCustomAmount] = useState('')

  return (
    <div className="px-4 py-3 border-b bg-blue-50/50">
      <div className="flex gap-2 mb-3">
        <button type="button" onClick={() => setMode('catalog')}
          className={`text-xs px-3 py-1 rounded-full font-medium ${mode === 'catalog' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}>
          From Settings
        </button>
        <button type="button" onClick={() => setMode('custom')}
          className={`text-xs px-3 py-1 rounded-full font-medium ${mode === 'custom' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}>
          Custom Line
        </button>
        <button type="button" onClick={onClose} className="ml-auto text-gray-400 hover:text-gray-600 text-sm">✕</button>
      </div>

      {mode === 'catalog' ? (
        <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-lg bg-white">
          {catalog.length === 0 && (
            <p className="text-xs text-gray-400 italic px-3 py-3">
              No {type === 'EARNING' ? 'earnings' : 'deductions'} configured in Settings yet.
            </p>
          )}
          {catalog.map(s => (
            <button key={s.id} type="button" onClick={() => onPick(s)}
              className="w-full flex justify-between items-center px-3 py-2 text-sm hover:bg-gray-50 border-b last:border-b-0 border-gray-100">
              <span>{s.name}</span>
              <span className="text-xs text-gray-400">
                {s.calculationType === 'Percentage' ? `${s.value}%` : s.value != null ? `₱${s.value.toFixed(2)}` : '—'}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="block text-xs text-gray-500 mb-1">Name</label>
            <input value={customName} onChange={e => setCustomName(e.target.value)}
              placeholder={type === 'EARNING' ? 'e.g. Referral Bonus' : 'e.g. Uniform Deduction'}
              className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div className="w-32">
            <label className="block text-xs text-gray-500 mb-1">Amount (₱)</label>
            <input type="number" step="0.01" value={customAmount} onChange={e => setCustomAmount(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <button type="button"
            onClick={() => { onCustom(customName, customAmount); setCustomName(''); setCustomAmount('') }}
            className="bg-blue-600 hover:bg-blue-700 text-white text-sm px-4 py-1.5 rounded-lg font-medium">
            Add
          </button>
        </div>
      )}
    </div>
  )
}

function getDefaultWeek() {
  const today     = new Date()
  const day       = today.getDay()
  const daysToWed = (day - 3 + 7) % 7
  const wed       = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysToWed)
  const tue       = new Date(wed.getFullYear(), wed.getMonth(), wed.getDate() + 6)
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  return { weekStart: fmt(wed), weekEnd: fmt(tue) }
}