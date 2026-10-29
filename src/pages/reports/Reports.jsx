import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import Layout from '../../components/Layout'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'
import PayslipSummaryGrid from './PayslipSummaryGrid'
import PayslipPreviewModal from '../../components/PayslipPreviewModal'
import { getCombinedSummary, getPayrollTotals, getAttendanceSummary } from '../../services/reportService'
import { getDepartments } from '../../services/departmentService'
import { getPositions } from '../../services/positionService'
import { getUser } from '../../services/authService'
import { deletePayroll } from '../../services/payrollService'

const toYMD = d => d?.toISOString().split('T')[0]

const statusBadge = status => ({
  APPROVED:  'bg-green-100 text-green-700',
  GENERATED: 'bg-yellow-100 text-yellow-700',
  PENDING:   'bg-gray-100 text-gray-500',
}[status] ?? 'bg-gray-100 text-gray-500')

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]
const ATTENDANCE_STATUS_OPTIONS = ['PRESENT', 'LATE', 'HALFDAY', 'ABSENT', 'REST DAY']
const PAYMENT_METHOD_OPTIONS = ['CASH', 'AUB', 'BDO']

function PageControls({
  rows,
  pageSize,
  setPageSize,
  showAll,
  setShowAll,
  page,
  setPage,
  pageSizeOptions,
}) {
  const effectivePageSize = showAll ? 'All' : pageSize
  const pages = effectivePageSize === 'All'
    ? 1
    : Math.max(1, Math.ceil(rows.length / effectivePageSize))

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t bg-gray-50 text-sm">
      <div className="flex items-center gap-3 text-gray-500">
        <div className="flex items-center gap-2">
          <span>Rows per page:</span>
          <select value={pageSize} disabled={showAll}
            onChange={e => { setPageSize(Number(e.target.value)); setPage(1) }}
            className="border border-gray-200 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:opacity-40 disabled:bg-gray-100">
            {pageSizeOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input type="checkbox" checked={showAll}
            onChange={e => { setShowAll(e.target.checked); setPage(1) }}
            className="w-4 h-4" />
          Show all
        </label>
        <span className="ml-2">{rows.length} total record{rows.length !== 1 ? 's' : ''}</span>
      </div>
      {!showAll && (
        <div className="flex items-center gap-2">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
            className="px-3 py-1 rounded-lg border border-gray-200 text-gray-600 disabled:opacity-40 hover:bg-gray-100">
            <i className="bi bi-chevron-left"></i>
          </button>
          <span className="text-gray-500">Page {page} of {pages}</span>
          <button onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages}
            className="px-3 py-1 rounded-lg border border-gray-200 text-gray-600 disabled:opacity-40 hover:bg-gray-100">
            <i className="bi bi-chevron-right"></i>
          </button>
        </div>
      )}
    </div>
  )
}

export default function Reports() {
  const navigate = useNavigate()
  const today        = new Date()
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)
  const currentUser  = getUser()
  const isEmployee   = currentUser?.systemRole === 'EMPLOYEE'
  const isSuperAdmin = currentUser?.systemRole === 'SUPER_ADMIN'

  const [activeTab, setActiveTab] = useState('payroll')
  const [payrollView, setPayrollView] = useState('table')

  const [dateRange, setDateRange] = useState([firstOfMonth, today])
  const [startDate, endDate]      = dateRange
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState('')
  const [success, setSuccess]     = useState('')

  const [departments, setDepartments] = useState([])
  const [positions, setPositions]     = useState([])

  const [combinedRows, setCombinedRows]   = useState([])
  const [payrollTotals, setPayrollTotals] = useState(null)
  const [filterDeptIds, setFilterDeptIds]         = useState([])
  const [filterPositionIds, setFilterPositionIds] = useState([])
  const [filterStatuses, setFilterStatuses]       = useState([])
  const [filterPaymentMethods, setFilterPaymentMethods] = useState([])

  const [includeStatuses, setIncludeStatuses] = useState(['PRESENT', 'LATE', 'HALFDAY', 'REST DAY'])

  const [attendRows, setAttendRows] = useState([])

  const [pageSize, setPageSize] = useState(25)
  const [showAll, setShowAll] = useState(false)
  const [page, setPage] = useState(1)
  const effectivePageSize = showAll ? 'All' : pageSize

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteReason, setDeleteReason] = useState('')
  const [deleting, setDeleting] = useState(false)

  // Quick-look preview — only meaningful for a real GENERATED/APPROVED
  // payroll, not a live-computed "preview" placeholder row (r.isPreview),
  // which has no saved payroll behind it to actually look at.
  const [previewTarget, setPreviewTarget] = useState(null) // { employeeId, weekStart, weekEnd }

  useEffect(() => {
    if (!isEmployee) {
      getDepartments().then(r => setDepartments(r.data)).catch(console.error)
      getPositions().then(r => setPositions(r.data)).catch(console.error)
    }
  }, [isEmployee])

  const handleDateChange = update => {
    setDateRange(update)
    setPage(1)
    if (update[0] && update[1]) {
      if (activeTab === 'payroll')    fetchPayroll(update[0], update[1])
      if (activeTab === 'attendance') fetchAttendance(update[0], update[1])
    }
  }

  const handleTabChange = tab => {
    setActiveTab(tab)
    setPage(1)
    if (!startDate || !endDate) return
    if (tab === 'payroll')    fetchPayroll(startDate, endDate)
    if (tab === 'attendance') fetchAttendance(startDate, endDate)
  }

  const fetchPayroll = async (
    from, to,
    deptIds = filterDeptIds,
    posIds = filterPositionIds,
    statuses = includeStatuses
  ) => {
    setLoading(true); setError('')
    try {
      const [rowsRes, totalsRes] = await Promise.all([
        getCombinedSummary(toYMD(from), toYMD(to), deptIds, posIds, statuses),
        isEmployee ? Promise.resolve({ data: null }) : getPayrollTotals(toYMD(from), toYMD(to), deptIds, posIds),
      ])
      setCombinedRows(rowsRes.data)
      setPayrollTotals(totalsRes.data)
    } catch { setError('Failed to load payroll report.') }
    finally { setLoading(false) }
  }

  const fetchAttendance = async (from, to, deptIds = filterDeptIds, posIds = filterPositionIds) => {
    setLoading(true); setError('')
    try {
      const res = await getAttendanceSummary(toYMD(from), toYMD(to), deptIds, posIds)
      setAttendRows(res.data)
    } catch { setError('Failed to load attendance report.') }
    finally { setLoading(false) }
  }

  const handleDeptFilterChange = newDeptIds => {
    setFilterDeptIds(newDeptIds)
    setPage(1)
    const stillValid = filterPositionIds.filter(pid => {
      const p = positions.find(p => String(p.positionId) === String(pid))
      return newDeptIds.length === 0 || newDeptIds.includes(p?.department?.departmentId)
    })
    setFilterPositionIds(stillValid)
    if (activeTab === 'payroll')    fetchPayroll(startDate, endDate, newDeptIds, stillValid)
    if (activeTab === 'attendance') fetchAttendance(startDate, endDate, newDeptIds, stillValid)
  }

  const handlePositionFilterChange = newPosIds => {
    setFilterPositionIds(newPosIds)
    setPage(1)
    if (activeTab === 'payroll')    fetchPayroll(startDate, endDate, filterDeptIds, newPosIds)
    if (activeTab === 'attendance') fetchAttendance(startDate, endDate, filterDeptIds, newPosIds)
  }

  const toggleAttendanceStatus = status => {
    setIncludeStatuses(prev => {
      const next = prev.includes(status) ? prev.filter(s => s !== status) : [...prev, status]
      if (activeTab === 'payroll' && startDate && endDate) {
        fetchPayroll(startDate, endDate, filterDeptIds, filterPositionIds, next)
      }
      return next
    })
    setPage(1)
  }

  const togglePaymentMethod = method => {
    setFilterPaymentMethods(prev =>
      prev.includes(method) ? prev.filter(m => m !== method) : [...prev, method])
    setPage(1)
  }

  const filteredPositions = filterDeptIds.length === 0
    ? positions
    : positions.filter(p => filterDeptIds.includes(p.department?.departmentId))

  const filteredPayroll = combinedRows.filter(r =>
    (filterStatuses.length === 0 || filterStatuses.includes(r.status)) &&
    (filterPaymentMethods.length === 0 || filterPaymentMethods.includes(r.paymentMethod))
  )

  const printableRows = filteredPayroll.filter(r => !r.isPreview)

  const STATUS_OPTIONS = [
    { value: 'APPROVED',  label: 'Approved' },
    { value: 'GENERATED', label: 'Generated' },
    { value: 'PENDING',   label: 'Pending' },
  ]

  const earningColumns = useMemo(() => {
    const seen = []
    filteredPayroll.forEach(r => (r.earnings || []).forEach(e => {
      if (!seen.includes(e.name)) seen.push(e.name)
    }))
    return seen
  }, [filteredPayroll])

  const deductionColumns = useMemo(() => {
    const seen = []
    filteredPayroll.forEach(r => (r.deductions || []).forEach(d => {
      if (!seen.includes(d.name)) seen.push(d.name)
    }))
    return seen
  }, [filteredPayroll])

  const getItemAmount = (items, name) => {
    const found = (items || []).find(i => i.name === name)
    return found ? found.amount : null
  }

  const payrollFooterTotals = useMemo(() => {
    const t = {
      noDays: 0, regHours: 0, otHours: 0, totalHours: 0,
      basicPay: 0, grossPay: 0, totalDeductions: 0, netPay: 0,
      earnings: {}, deductions: {}
    }
    filteredPayroll.forEach(r => {
      t.noDays += r.noDays || 0
      t.regHours += r.regHours || 0
      t.otHours += r.otHours || 0
      t.totalHours += r.totalHours || 0
      t.basicPay += r.basicPay || 0
      t.grossPay += r.grossPay || 0
      t.totalDeductions += r.totalDeductions || 0
      t.netPay += r.netPay || 0
      earningColumns.forEach(name => {
        const amt = getItemAmount(r.earnings, name)
        if (amt != null) t.earnings[name] = (t.earnings[name] || 0) + amt
      })
      deductionColumns.forEach(name => {
        const amt = getItemAmount(r.deductions, name)
        if (amt != null) t.deductions[name] = (t.deductions[name] || 0) + amt
      })
    })
    return t
  }, [filteredPayroll, earningColumns, deductionColumns])

  const attendanceFooterTotals = useMemo(() => {
    const t = { totalDays: 0, totalHours: 0, totalOT: 0 }
    attendRows.forEach(r => {
      t.totalDays += r.totalDays || 0
      t.totalHours += r.totalHours || 0
      t.totalOT += r.totalOT || 0
    })
    return t
  }, [attendRows])

  const applyPage = rows => {
    if (effectivePageSize === 'All') return rows
    const start = (page - 1) * effectivePageSize
    return rows.slice(start, start + effectivePageSize)
  }

  const pagedPayroll = applyPage(filteredPayroll)
  const pagedAttend  = applyPage(attendRows)

  const openDeleteConfirm = row => {
    setDeleteReason('')
    setDeleteTarget({
      payrollId: row.payrollId,
      name: row.employeeName,
      status: row.status,
      weekStart: row.weekStart,
      weekEnd: row.weekEnd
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
      setSuccess(`Payroll for ${deleteTarget.name} (${deleteTarget.weekStart} – ${deleteTarget.weekEnd}) deleted.`)
      setDeleteTarget(null)
      if (startDate && endDate) fetchPayroll(startDate, endDate)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete payroll.')
    } finally {
      setDeleting(false)
    }
  }

  const exportPayrollExcel = async () => {
    const wb    = new ExcelJS.Workbook()
    const sheet = wb.addWorksheet('Payroll Report')

    const baseCols = isEmployee
      ? [
          { header: 'Period Start', key: 'weekStart', width: 14 },
          { header: 'Period End',   key: 'weekEnd',   width: 14 },
          { header: 'Status',       key: 'status',    width: 12 },
        ]
      : [
          { header: 'Employee',   key: 'employeeName', width: 24 },
          { header: 'Position',   key: 'position',     width: 18 },
          { header: 'Department', key: 'department',   width: 18 },
          { header: 'Week Start', key: 'weekStart',     width: 14 },
          { header: 'Week End',   key: 'weekEnd',       width: 14 },
          { header: 'Status',     key: 'status',        width: 12 },
        ]

    const attendanceCols = [
      { header: 'No. Days', key: 'noDays',     width: 10 },
      { header: 'Reg Hrs',  key: 'regHours',   width: 10 },
      { header: 'OT',       key: 'otHours',    width: 10 },
      { header: 'Total Hrs',key: 'totalHours', width: 10 },
      { header: 'Total Salary', key: 'basicPay', width: 14 },
    ]

    const earningCols = earningColumns.map(name => ({ header: name, key: `e_${name}`, width: 14 }))
    const deductionCols = deductionColumns.map(name => ({ header: name, key: `d_${name}`, width: 14 }))

    sheet.columns = [
      ...baseCols,
      ...attendanceCols,
      ...earningCols,
      { header: 'Gross Pay', key: 'grossPay', width: 14 },
      ...deductionCols,
      { header: 'Total Deductions', key: 'totalDeductions', width: 14 },
      { header: 'Net Pay', key: 'netPay', width: 14 },
    ]

    sheet.getRow(1).eachCell(cell => {
      cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }
      cell.font      = { color: { argb: 'FFFFFFFF' }, bold: true }
      cell.alignment = { horizontal: 'center' }
    })

    filteredPayroll.forEach(r => {
      const row = { ...r }
      earningColumns.forEach(name => { row[`e_${name}`] = getItemAmount(r.earnings, name) ?? '' })
      deductionColumns.forEach(name => { row[`d_${name}`] = getItemAmount(r.deductions, name) ?? '' })
      sheet.addRow(row)
    })

    const totalsRow = {
      employeeName: 'TOTAL',
      noDays: payrollFooterTotals.noDays,
      regHours: payrollFooterTotals.regHours,
      otHours: payrollFooterTotals.otHours,
      totalHours: payrollFooterTotals.totalHours,
      basicPay: payrollFooterTotals.basicPay,
      grossPay: payrollFooterTotals.grossPay,
      totalDeductions: payrollFooterTotals.totalDeductions,
      netPay: payrollFooterTotals.netPay
    }
    earningColumns.forEach(name => { totalsRow[`e_${name}`] = payrollFooterTotals.earnings[name] || 0 })
    deductionColumns.forEach(name => { totalsRow[`d_${name}`] = payrollFooterTotals.deductions[name] || 0 })
    const addedRow = sheet.addRow(totalsRow)
    addedRow.eachCell(cell => { cell.font = { bold: true } })

    const buffer = await wb.xlsx.writeBuffer()
    saveAs(new Blob([buffer]), `payroll_report_${toYMD(startDate)}_${toYMD(endDate)}.xlsx`)
  }

  const exportPayrollPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' })
    doc.setFontSize(14)
    doc.text(isEmployee ? 'My Payroll Report' : 'Payroll Report', 14, 15)
    doc.setFontSize(9)
    doc.text(`Period: ${toYMD(startDate)} to ${toYMD(endDate)}`, 14, 22)

    const baseHead = isEmployee
      ? ['Period Start', 'Period End', 'Status']
      : ['Employee', 'Position', 'Department', 'Week', 'Status']
    const attendanceHead = ['No. Days', 'Reg Hrs', 'OT', 'Total Hrs', 'Total Salary']
    const head = [[...baseHead, ...attendanceHead, ...earningColumns, 'Gross', ...deductionColumns, 'Deductions', 'Net Pay']]

    const body = filteredPayroll.map(r => {
      const base = isEmployee
        ? [r.weekStart, r.weekEnd, r.status]
        : [r.employeeName, r.position, r.department, `${r.weekStart} – ${r.weekEnd}`, r.status]
      const attendance = [r.noDays, r.regHours?.toFixed(1), r.otHours?.toFixed(1), r.totalHours?.toFixed(1), `₱${r.basicPay?.toFixed(2)}`]
      const earningVals = earningColumns.map(name => {
        const amt = getItemAmount(r.earnings, name)
        return amt != null ? `₱${amt.toFixed(2)}` : '—'
      })
      const deductionVals = deductionColumns.map(name => {
        const amt = getItemAmount(r.deductions, name)
        return amt != null ? `₱${amt.toFixed(2)}` : '—'
      })
      return [...base, ...attendance, ...earningVals, `₱${r.grossPay?.toFixed(2)}`, ...deductionVals, `₱${r.totalDeductions?.toFixed(2)}`, `₱${r.netPay?.toFixed(2)}`]
    })

    const totalsBase = isEmployee ? ['', '', ''] : ['TOTAL', '', '', '', '']
    const totalsAttendance = [
      payrollFooterTotals.noDays,
      payrollFooterTotals.regHours.toFixed(1),
      payrollFooterTotals.otHours.toFixed(1),
      payrollFooterTotals.totalHours.toFixed(1),
      `₱${payrollFooterTotals.basicPay.toFixed(2)}`
    ]
    const totalsEarnings = earningColumns.map(name => `₱${(payrollFooterTotals.earnings[name] || 0).toFixed(2)}`)
    const totalsDeductions = deductionColumns.map(name => `₱${(payrollFooterTotals.deductions[name] || 0).toFixed(2)}`)
    body.push([...totalsBase, ...totalsAttendance, ...totalsEarnings, `₱${payrollFooterTotals.grossPay.toFixed(2)}`, ...totalsDeductions, `₱${payrollFooterTotals.totalDeductions.toFixed(2)}`, `₱${payrollFooterTotals.netPay.toFixed(2)}`])

    autoTable(doc, {
      startY: 28, head, body,
      headStyles:         { fillColor: [37, 99, 235] },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      styles:             { fontSize: 6.5, halign: 'center' },
      didParseCell: data => {
        if (data.row.index === body.length - 1) data.cell.styles.fontStyle = 'bold'
      }
    })
    doc.save(`payroll_report_${toYMD(startDate)}_${toYMD(endDate)}.pdf`)
  }

  const exportAttendanceExcel = async () => {
    const wb    = new ExcelJS.Workbook()
    const sheet = wb.addWorksheet('Attendance Summary')
    sheet.columns = isEmployee
      ? [
          { header: 'Days Worked', key: 'totalDays',  width: 14 },
          { header: 'Total Hours', key: 'totalHours', width: 14 },
          { header: 'OT Hours',    key: 'totalOT',    width: 12 },
        ]
      : [
          { header: 'Employee',    key: 'employeeName', width: 24 },
          { header: 'Position',    key: 'position',     width: 18 },
          { header: 'Department',  key: 'department',   width: 18 },
          { header: 'Days Worked', key: 'totalDays',    width: 14 },
          { header: 'Total Hours', key: 'totalHours',   width: 14 },
          { header: 'OT Hours',    key: 'totalOT',      width: 12 },
        ]
    sheet.getRow(1).eachCell(cell => {
      cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }
      cell.font      = { color: { argb: 'FFFFFFFF' }, bold: true }
      cell.alignment = { horizontal: 'center' }
    })
    attendRows.forEach(r => sheet.addRow(r))
    const totalsRow = isEmployee
      ? { totalDays: attendanceFooterTotals.totalDays, totalHours: attendanceFooterTotals.totalHours, totalOT: attendanceFooterTotals.totalOT }
      : { employeeName: 'TOTAL', totalDays: attendanceFooterTotals.totalDays, totalHours: attendanceFooterTotals.totalHours, totalOT: attendanceFooterTotals.totalOT }
    const addedRow = sheet.addRow(totalsRow)
    addedRow.eachCell(cell => { cell.font = { bold: true } })
    const buffer = await wb.xlsx.writeBuffer()
    saveAs(new Blob([buffer]), `attendance_summary_${toYMD(startDate)}_${toYMD(endDate)}.xlsx`)
  }

  const exportAttendancePDF = () => {
    const doc = new jsPDF()
    doc.setFontSize(14)
    doc.text(isEmployee ? 'My Attendance Summary' : 'Attendance Summary Report', 14, 15)
    doc.setFontSize(9)
    doc.text(`Period: ${toYMD(startDate)} to ${toYMD(endDate)}`, 14, 22)

    const head = isEmployee
      ? [['Days Worked', 'Total Hours', 'OT Hours']]
      : [['Employee', 'Position', 'Department', 'Days Worked', 'Total Hours', 'OT Hours']]

    const body = attendRows.map(r => isEmployee
      ? [r.totalDays, r.totalHours, r.totalOT]
      : [r.employeeName, r.position, r.department, r.totalDays, r.totalHours, r.totalOT]
    )
    body.push(isEmployee
      ? [attendanceFooterTotals.totalDays, attendanceFooterTotals.totalHours, attendanceFooterTotals.totalOT]
      : ['TOTAL', '', '', attendanceFooterTotals.totalDays, attendanceFooterTotals.totalHours, attendanceFooterTotals.totalOT]
    )

    autoTable(doc, {
      startY: 28, head, body,
      headStyles:         { fillColor: [37, 99, 235] },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      styles:             { fontSize: 8, halign: 'center' },
      didParseCell: data => {
        if (data.row.index === body.length - 1) data.cell.styles.fontStyle = 'bold'
      }
    })
    doc.save(`attendance_summary_${toYMD(startDate)}_${toYMD(endDate)}.pdf`)
  }

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">
          {isEmployee ? 'My Reports' : 'Reports'}
        </h2>
      </div>

      <div className="flex gap-1 border-b border-gray-200 mb-5">
        {[
          { id: 'payroll',    label: 'Payroll',    icon: 'bi-cash-stack' },
          { id: 'attendance', label: 'Attendance', icon: 'bi-calendar-check' },
        ].map(tab => (
          <button key={tab.id} onClick={() => handleTabChange(tab.id)}
            className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium border-b-2 transition
              ${activeTab === tab.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            <i className={`bi ${tab.icon}`}></i> {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-5">
        <DatePicker selectsRange startDate={startDate} endDate={endDate}
          onChange={handleDateChange} dateFormat="yyyy-MM-dd"
          placeholderText="Select date range"
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 w-64" />

        {!isEmployee && (
          <>
            <MultiSelectDropdown
              label="Department"
              options={departments}
              selected={filterDeptIds}
              onChange={handleDeptFilterChange}
              getKey={d => d.departmentId}
              getLabel={d => d.name}
            />
            <MultiSelectDropdown
              label="Position"
              options={filteredPositions}
              selected={filterPositionIds}
              onChange={handlePositionFilterChange}
              getKey={p => p.positionId}
              getLabel={p => p.title}
            />
            {activeTab === 'payroll' && (
              <MultiSelectDropdown
                label="Status"
                options={STATUS_OPTIONS}
                selected={filterStatuses}
                onChange={ids => { setFilterStatuses(ids); setPage(1) }}
                getKey={o => o.value}
                getLabel={o => o.label}
              />
            )}
            {activeTab === 'payroll' && (
              <div className="flex items-center gap-2 text-sm text-gray-600 border border-gray-200 rounded-lg px-3 py-2">
                <span className="font-medium text-gray-700">Payment:</span>
                {PAYMENT_METHOD_OPTIONS.map(method => (
                  <label key={method} className="flex items-center gap-1 cursor-pointer select-none">
                    <input type="checkbox"
                      checked={filterPaymentMethods.includes(method)}
                      onChange={() => togglePaymentMethod(method)}
                      className="w-4 h-4" />
                    {method}
                  </label>
                ))}
              </div>
            )}
          </>
        )}

        <div className="flex gap-2 ml-auto">
          {activeTab === 'payroll' && (
            <>
              <div className="flex border border-gray-200 rounded-lg overflow-hidden mr-2">
                <button onClick={() => setPayrollView('table')}
                  className={`text-sm font-medium px-3 py-2 flex items-center gap-1.5 transition
                    ${payrollView === 'table' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                  <i className="bi bi-table"></i> Table
                </button>
                <button onClick={() => setPayrollView('summary')}
                  className={`text-sm font-medium px-3 py-2 flex items-center gap-1.5 transition border-l border-gray-200
                    ${payrollView === 'summary' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                  <i className="bi bi-receipt-cutoff"></i> Payslip Summary
                </button>
              </div>
              <button onClick={exportPayrollExcel} disabled={filteredPayroll.length === 0}
                className="border border-green-600 text-green-600 hover:bg-green-50 disabled:opacity-40 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
                <i className="bi bi-file-earmark-excel"></i> Excel
              </button>
              <button onClick={exportPayrollPDF} disabled={filteredPayroll.length === 0}
                className="border border-red-500 text-red-500 hover:bg-red-50 disabled:opacity-40 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
                <i className="bi bi-file-earmark-pdf"></i> PDF
              </button>
            </>
          )}
          {activeTab === 'attendance' && (
            <>
              <button onClick={exportAttendanceExcel} disabled={attendRows.length === 0}
                className="border border-green-600 text-green-600 hover:bg-green-50 disabled:opacity-40 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
                <i className="bi bi-file-earmark-excel"></i> Excel
              </button>
              <button onClick={exportAttendancePDF} disabled={attendRows.length === 0}
                className="border border-red-500 text-red-500 hover:bg-red-50 disabled:opacity-40 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
                <i className="bi bi-file-earmark-pdf"></i> PDF
              </button>
            </>
          )}
        </div>
      </div>

      {activeTab === 'payroll' && (
        <div className="flex items-center gap-4 mb-4 text-sm text-gray-600 flex-wrap">
          <span className="font-medium text-gray-700">Count toward No. Days:</span>
          {ATTENDANCE_STATUS_OPTIONS.map(status => (
            <label key={status} className="flex items-center gap-1.5 cursor-pointer select-none">
              <input type="checkbox" checked={includeStatuses.includes(status)}
                onChange={() => toggleAttendanceStatus(status)}
                className="w-4 h-4" />
              {status.charAt(0) + status.slice(1).toLowerCase()}
            </label>
          ))}
        </div>
      )}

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

      {activeTab === 'payroll' && (
        <>
          {!isEmployee && payrollTotals && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
              {[
                { label: 'Total Employees', value: payrollTotals.totalEmployees,            color: 'text-blue-700',   bg: 'bg-blue-50',   border: 'border-blue-200',   prefix: '' },
                { label: 'Total Basic Pay', value: payrollTotals.totalBasicPay?.toFixed(2), color: 'text-gray-700',   bg: 'bg-gray-50',   border: 'border-gray-200',   prefix: '₱' },
                { label: 'Total Gross Pay', value: payrollTotals.totalGrossPay?.toFixed(2), color: 'text-green-700',  bg: 'bg-green-50',  border: 'border-green-200',  prefix: '₱' },
                { label: 'Total Net Pay',   value: payrollTotals.totalNetPay?.toFixed(2),   color: 'text-purple-700', bg: 'bg-purple-50', border: 'border-purple-200', prefix: '₱' },
              ].map(c => (
                <div key={c.label} className={`${c.bg} border ${c.border} rounded-xl p-4`}>
                  <p className="text-xs text-gray-500 mb-1">{c.label}</p>
                  <p className={`text-xl font-bold ${c.color}`}>{c.prefix}{c.value}</p>
                </div>
              ))}
            </div>
          )}

          {!isEmployee && payrollTotals?.byDepartment?.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm mb-5 overflow-hidden">
              <div className="px-4 py-3 border-b bg-gray-50">
                <h3 className="font-semibold text-gray-700 text-sm">By Department</h3>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    {['Department', 'Employees', 'Basic Pay', 'Gross Pay', 'Deductions', 'Net Pay'].map(h => (
                      <th key={h} className="px-4 py-2 text-center text-xs font-semibold text-gray-600">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payrollTotals.byDepartment.map((d, i) => (
                    <tr key={d.department} className={`border-t ${i % 2 === 1 ? 'bg-gray-50' : ''}`}>
                      <td className="px-4 py-2 text-center font-medium">{d.department}</td>
                      <td className="px-4 py-2 text-center">{d.employeeCount}</td>
                      <td className="px-4 py-2 text-center">₱{d.totalBasicPay?.toFixed(2)}</td>
                      <td className="px-4 py-2 text-center text-green-700 font-medium">₱{d.totalGrossPay?.toFixed(2)}</td>
                      <td className="px-4 py-2 text-center text-red-600">₱{d.totalDeductions?.toFixed(2)}</td>
                      <td className="px-4 py-2 text-center text-blue-700 font-bold">₱{d.totalNetPay?.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {payrollView === 'table' ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
              {loading ? (
                <div className="text-center text-gray-400 py-12">Loading...</div>
              ) : (
                <>
                  <table className="w-full text-sm min-w-max">
                    <thead className="bg-blue-600 text-white">
                      <tr>
                        {isEmployee
                          ? ['Period Start', 'Period End', 'Status'].map(h => (
                              <th key={h} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{h}</th>))
                          : ['Employee', 'Position', 'Department', 'Week', 'Status'].map(h => (
                              <th key={h} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{h}</th>))
                        }
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">No. Days</th>
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Reg Hrs</th>
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">OT</th>
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Total Hrs</th>
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Total Salary</th>
                        {earningColumns.map(name => (
                          <th key={`eh_${name}`} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{name}</th>
                        ))}
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Gross Pay</th>
                        {deductionColumns.map(name => (
                          <th key={`dh_${name}`} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{name}</th>
                        ))}
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Total Deductions</th>
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Net Pay</th>
                        <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedPayroll.map((r, i) => (
                        <tr key={`${r.employeeId}_${r.weekStart}_${r.isPreview ? 'p' : 's'}`}
                          className={`border-t border-gray-100 transition-colors
                            ${r.isPreview
                              ? 'bg-gray-50/70 hover:bg-gray-100 italic text-gray-500'
                              : `hover:bg-blue-50 ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}`}>
                          {isEmployee ? (
                            <>
                              <td className="px-4 py-3 text-center whitespace-nowrap">{r.weekStart}</td>
                              <td className="px-4 py-3 text-center whitespace-nowrap">{r.weekEnd}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-4 py-3 text-center font-medium">{r.employeeName}</td>
                              <td className="px-4 py-3 text-center">{r.position}</td>
                              <td className="px-4 py-3 text-center">{r.department}</td>
                              <td className="px-4 py-3 text-center text-xs">{r.weekStart}<br/>{r.weekEnd}</td>
                            </>
                          )}
                          <td className="px-4 py-3 text-center">
                            <span className={`px-2 py-1 rounded text-xs font-semibold ${statusBadge(r.status)}`}>
                              {r.status}
                            </span>
                            {r.isPreview && (
                              <span className="ml-1.5 text-[10px] uppercase tracking-wide text-gray-400 font-semibold">
                                (preview)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">{r.noDays}</td>
                          <td className="px-4 py-3 text-center text-green-700">{r.regHours?.toFixed(1)}</td>
                          <td className="px-4 py-3 text-center text-orange-600">{r.otHours?.toFixed(1)}</td>
                          <td className="px-4 py-3 text-center font-bold text-blue-700">{r.totalHours?.toFixed(1)}</td>
                          <td className="px-4 py-3 text-center">₱{r.basicPay?.toFixed(2)}</td>
                          {earningColumns.map(name => {
                            const amt = getItemAmount(r.earnings, name)
                            return (
                              <td key={`e_${r.employeeId}_${name}`} className="px-4 py-3 text-center text-green-700">
                                {amt != null ? `₱${amt.toFixed(2)}` : '—'}
                              </td>
                            )
                          })}
                          <td className="px-4 py-3 text-center text-green-700 font-medium">₱{r.grossPay?.toFixed(2)}</td>
                          {deductionColumns.map(name => {
                            const amt = getItemAmount(r.deductions, name)
                            return (
                              <td key={`d_${r.employeeId}_${name}`} className="px-4 py-3 text-center text-red-600">
                                {amt != null ? `₱${amt.toFixed(2)}` : '—'}
                              </td>
                            )
                          })}
                          <td className="px-4 py-3 text-center text-red-600">₱{r.totalDeductions?.toFixed(2)}</td>
                          <td className="px-4 py-3 text-center text-blue-700 font-bold">₱{r.netPay?.toFixed(2)}</td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              {!r.isPreview && (r.status === 'GENERATED' || r.status === 'APPROVED') && (
                                <button onClick={() => setPreviewTarget({ employeeId: r.employeeId, weekStart: r.weekStart, weekEnd: r.weekEnd })}
                                  title="Quick preview"
                                  className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-xs px-2 py-1.5 rounded-lg">
                                  <i className="bi bi-eye"></i>
                                </button>
                              )}
                              {isSuperAdmin && !r.isPreview && r.payrollId > 0 && (
                                <button onClick={() => openDeleteConfirm(r)}
                                  title="Delete this payroll"
                                  className="border border-red-600 text-red-600 hover:bg-red-50 text-xs px-2 py-1.5 rounded-lg">
                                  <i className="bi bi-trash"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredPayroll.length === 0 && !loading && (
                        <tr><td colSpan={99} className="text-center text-gray-400 italic py-10">
                          {startDate && endDate ? 'No records found for this period.' : 'Select a date range to load data.'}
                        </td></tr>
                      )}
                      {filteredPayroll.length > 0 && (
                        <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                          <td colSpan={isEmployee ? 3 : 5} className="px-4 py-3 text-right text-xs text-gray-600">TOTAL</td>
                          <td className="px-4 py-3 text-center">{payrollFooterTotals.noDays}</td>
                          <td className="px-4 py-3 text-center text-green-700">{payrollFooterTotals.regHours.toFixed(1)}</td>
                          <td className="px-4 py-3 text-center text-orange-600">{payrollFooterTotals.otHours.toFixed(1)}</td>
                          <td className="px-4 py-3 text-center text-blue-700">{payrollFooterTotals.totalHours.toFixed(1)}</td>
                          <td className="px-4 py-3 text-center">₱{payrollFooterTotals.basicPay.toFixed(2)}</td>
                          {earningColumns.map(name => (
                            <td key={`fe_${name}`} className="px-4 py-3 text-center text-green-700">
                              ₱{(payrollFooterTotals.earnings[name] || 0).toFixed(2)}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-center text-green-700">₱{payrollFooterTotals.grossPay.toFixed(2)}</td>
                          {deductionColumns.map(name => (
                            <td key={`fd_${name}`} className="px-4 py-3 text-center text-red-600">
                              ₱{(payrollFooterTotals.deductions[name] || 0).toFixed(2)}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-center text-red-600">₱{payrollFooterTotals.totalDeductions.toFixed(2)}</td>
                          <td className="px-4 py-3 text-center text-blue-700">₱{payrollFooterTotals.netPay.toFixed(2)}</td>
                          <td className="px-4 py-3"></td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  <PageControls
                    rows={filteredPayroll}
                    pageSize={pageSize}
                    setPageSize={setPageSize}
                    showAll={showAll}
                    setShowAll={setShowAll}
                    page={page}
                    setPage={setPage}
                    pageSizeOptions={PAGE_SIZE_OPTIONS}
                  />
                </>
              )}
            </div>
          ) : (
            <PayslipSummaryGrid
              rows={printableRows}
              loading={loading}
              isSuperAdmin={isSuperAdmin}
              onDeleteClick={openDeleteConfirm}
            />
          )}
        </>
      )}

      {activeTab === 'attendance' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
          {loading ? (
            <div className="text-center text-gray-400 py-12">Loading...</div>
          ) : (
            <>
              <table className="w-full text-sm min-w-max">
                <thead className="bg-blue-600 text-white">
                  <tr>
                    {isEmployee
                      ? ['Days Worked', 'Total Hours', 'OT Hours'].map(h => (
                          <th key={h} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{h}</th>
                        ))
                      : ['Employee', 'Position', 'Department', 'Days Worked', 'Total Hours', 'OT Hours'].map(h => (
                          <th key={h} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{h}</th>
                        ))
                    }
                  </tr>
                </thead>
                <tbody>
                  {pagedAttend.map((r, i) => (
                    <tr key={r.employeeId ?? i}
                      className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                      {!isEmployee && (
                        <>
                          <td className="px-4 py-3 text-center font-medium">{r.employeeName}</td>
                          <td className="px-4 py-3 text-center">{r.position}</td>
                          <td className="px-4 py-3 text-center">{r.department}</td>
                        </>
                      )}
                      <td className="px-4 py-3 text-center font-medium text-blue-700">{r.totalDays}</td>
                      <td className="px-4 py-3 text-center font-medium text-green-700">{r.totalHours}</td>
                      <td className="px-4 py-3 text-center font-medium text-orange-600">{r.totalOT}</td>
                    </tr>
                  ))}
                  {attendRows.length === 0 && !loading && (
                    <tr><td colSpan={isEmployee ? 3 : 6} className="text-center text-gray-400 italic py-10">
                      {startDate && endDate ? 'No attendance records found for this period.' : 'Select a date range to load data.'}
                    </td></tr>
                  )}
                  {attendRows.length > 0 && (
                    <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                      <td colSpan={isEmployee ? 0 : 3} className={isEmployee ? 'hidden' : 'px-4 py-3 text-right text-xs text-gray-600'}>TOTAL</td>
                      <td className="px-4 py-3 text-center text-blue-700">{attendanceFooterTotals.totalDays}</td>
                      <td className="px-4 py-3 text-center text-green-700">{attendanceFooterTotals.totalHours.toFixed(2)}</td>
                      <td className="px-4 py-3 text-center text-orange-600">{attendanceFooterTotals.totalOT.toFixed(2)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <PageControls
                rows={attendRows}
                pageSize={pageSize}
                setPageSize={setPageSize}
                showAll={showAll}
                setShowAll={setShowAll}
                page={page}
                setPage={setPage}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
              />
            </>
          )}
        </div>
      )}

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
                <strong>{deleteTarget.name}</strong> covering{' '}
                <strong>{deleteTarget.weekStart} – {deleteTarget.weekEnd}</strong>.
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
          weekStart={previewTarget.weekStart}
          weekEnd={previewTarget.weekEnd}
          onClose={() => setPreviewTarget(null)}
          onViewFull={() => {
            const { employeeId, weekStart, weekEnd } = previewTarget
            setPreviewTarget(null)
            navigate(`/payroll/payslip/${employeeId}?weekStart=${weekStart}&weekEnd=${weekEnd}`)
          }}
        />
      )}
    </Layout>
  )
}