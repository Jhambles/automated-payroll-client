import { useState, useEffect } from 'react'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import Layout from '../../components/Layout'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'
import { getPayrollSummary, getPayrollTotals, getAttendanceSummary } from '../../services/reportService'
import { getDepartments } from '../../services/departmentService'
import { getPositions } from '../../services/positionService'
import { getUser } from '../../services/authService'

const toYMD = d => d?.toISOString().split('T')[0]

const statusBadge = status => ({
  APPROVED:  'bg-green-100 text-green-700',
  GENERATED: 'bg-yellow-100 text-yellow-700',
  PENDING:   'bg-gray-100 text-gray-500',
}[status] ?? 'bg-gray-100 text-gray-500')

export default function Reports() {
  const today        = new Date()
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)
  const currentUser  = getUser()
  const isEmployee   = currentUser?.systemRole === 'EMPLOYEE'

  const [activeTab, setActiveTab] = useState('payroll')
  const [dateRange, setDateRange] = useState([firstOfMonth, today])
  const [startDate, endDate]      = dateRange
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState('')

  // Filter option lists — fetched once, properly scoped server-side
  const [departments, setDepartments] = useState([])
  const [positions, setPositions]     = useState([])

  // Payroll state
  const [payrollRows, setPayrollRows]     = useState([])
  const [payrollTotals, setPayrollTotals] = useState(null)
  const [filterDeptIds, setFilterDeptIds]         = useState([])
  const [filterPositionIds, setFilterPositionIds] = useState([])
  const [filterStatuses, setFilterStatuses]       = useState([])

  // Attendance state
  const [attendRows, setAttendRows] = useState([])

  useEffect(() => {
    if (!isEmployee) {
      getDepartments().then(r => setDepartments(r.data)).catch(console.error)
      getPositions().then(r => setPositions(r.data)).catch(console.error)
    }
  }, [isEmployee])

  const handleDateChange = update => {
    setDateRange(update)
    if (update[0] && update[1]) {
      if (activeTab === 'payroll')    fetchPayroll(update[0], update[1])
      if (activeTab === 'attendance') fetchAttendance(update[0], update[1])
    }
  }

  const handleTabChange = tab => {
    setActiveTab(tab)
    if (!startDate || !endDate) return
    if (tab === 'payroll')    fetchPayroll(startDate, endDate)
    if (tab === 'attendance') fetchAttendance(startDate, endDate)
  }

  const fetchPayroll = async (from, to, deptIds = filterDeptIds, posIds = filterPositionIds) => {
    setLoading(true); setError('')
    try {
      const [rowsRes, totalsRes] = await Promise.all([
        getPayrollSummary(toYMD(from), toYMD(to), deptIds, posIds),
        isEmployee ? Promise.resolve({ data: null }) : getPayrollTotals(toYMD(from), toYMD(to), deptIds, posIds),
      ])
      setPayrollRows(rowsRes.data)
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
    if (activeTab === 'payroll')    fetchPayroll(startDate, endDate, filterDeptIds, newPosIds)
    if (activeTab === 'attendance') fetchAttendance(startDate, endDate, filterDeptIds, newPosIds)
  }

  const filteredPositions = filterDeptIds.length === 0
    ? positions
    : positions.filter(p => filterDeptIds.includes(p.department?.departmentId))

  // Status filter stays client-side (backend already scoped by dept/position/date)
  const filteredPayroll = payrollRows.filter(r =>
    filterStatuses.length === 0 || filterStatuses.includes(r.status)
  )

  const STATUS_OPTIONS = [
    { value: 'APPROVED',  label: 'Approved' },
    { value: 'GENERATED', label: 'Generated' },
    { value: 'PENDING',   label: 'Pending' },
  ]

  // ── Export helpers ─────────────────────────────────────────────────────────
  const exportPayrollExcel = async () => {
    const wb    = new ExcelJS.Workbook()
    const sheet = wb.addWorksheet('Payroll Report')

    if (isEmployee) {
      sheet.columns = [
        { header: 'Period Start', key: 'weekStart',       width: 14 },
        { header: 'Period End',   key: 'weekEnd',         width: 14 },
        { header: 'Status',       key: 'status',          width: 12 },
        { header: 'Basic Pay',    key: 'basicPay',        width: 14 },
        { header: 'Gross Pay',    key: 'grossPay',        width: 14 },
        { header: 'Deductions',   key: 'totalDeductions', width: 14 },
        { header: 'Net Pay',      key: 'netPay',          width: 14 },
      ]
    } else {
      sheet.columns = [
        { header: 'Employee',   key: 'employeeName',    width: 24 },
        { header: 'Position',   key: 'position',        width: 18 },
        { header: 'Department', key: 'department',      width: 18 },
        { header: 'Week Start', key: 'weekStart',       width: 14 },
        { header: 'Week End',   key: 'weekEnd',         width: 14 },
        { header: 'Status',     key: 'status',          width: 12 },
        { header: 'Basic Pay',  key: 'basicPay',        width: 14 },
        { header: 'Gross Pay',  key: 'grossPay',        width: 14 },
        { header: 'Deductions', key: 'totalDeductions', width: 14 },
        { header: 'Net Pay',    key: 'netPay',          width: 14 },
      ]
    }

    sheet.getRow(1).eachCell(cell => {
      cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }
      cell.font      = { color: { argb: 'FFFFFFFF' }, bold: true }
      cell.alignment = { horizontal: 'center' }
    })
    filteredPayroll.forEach(r => sheet.addRow(r))
    const buffer = await wb.xlsx.writeBuffer()
    saveAs(new Blob([buffer]), `payroll_report_${toYMD(startDate)}_${toYMD(endDate)}.xlsx`)
  }

  const exportPayrollPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' })
    doc.setFontSize(14)
    doc.text(isEmployee ? 'My Payroll Report' : 'Payroll Report', 14, 15)
    doc.setFontSize(9)
    doc.text(`Period: ${toYMD(startDate)} to ${toYMD(endDate)}`, 14, 22)

    const head = isEmployee
      ? [['Period Start', 'Period End', 'Status', 'Basic Pay', 'Gross Pay', 'Deductions', 'Net Pay']]
      : [['Employee', 'Position', 'Department', 'Week', 'Status', 'Basic', 'Gross', 'Deductions', 'Net Pay']]

    const body = filteredPayroll.map(r => isEmployee
      ? [r.weekStart, r.weekEnd, r.status,
         `₱${r.basicPay?.toFixed(2)}`, `₱${r.grossPay?.toFixed(2)}`,
         `₱${r.totalDeductions?.toFixed(2)}`, `₱${r.netPay?.toFixed(2)}`]
      : [r.employeeName, r.position, r.department,
         `${r.weekStart} – ${r.weekEnd}`, r.status,
         `₱${r.basicPay?.toFixed(2)}`, `₱${r.grossPay?.toFixed(2)}`,
         `₱${r.totalDeductions?.toFixed(2)}`, `₱${r.netPay?.toFixed(2)}`]
    )

    autoTable(doc, {
      startY: 28, head, body,
      headStyles:         { fillColor: [37, 99, 235] },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      styles:             { fontSize: 7, halign: 'center' },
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

    autoTable(doc, {
      startY: 28, head, body,
      headStyles:         { fillColor: [37, 99, 235] },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      styles:             { fontSize: 8, halign: 'center' },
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

      {/* Tabs */}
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

      {/* Controls row */}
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
                onChange={setFilterStatuses}
                getKey={o => o.value}
                getLabel={o => o.label}
              />
            )}
          </>
        )}

        {/* Export buttons */}
        <div className="flex gap-2 ml-auto">
          {activeTab === 'payroll' && (
            <>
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

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">{error}</div>
      )}

      {/* ── Payroll Tab ──────────────────────────────────────────────────────── */}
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

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
            {loading ? (
              <div className="text-center text-gray-400 py-12">Loading...</div>
            ) : (
              <table className="w-full text-sm min-w-max">
                <thead className="bg-blue-600 text-white">
                  <tr>
                    {isEmployee
                      ? ['Period Start', 'Period End', 'Status', 'Basic Pay', 'Gross Pay', 'Deductions', 'Net Pay'].map(h => (
                          <th key={h} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{h}</th>
                        ))
                      : ['Employee', 'Position', 'Department', 'Week', 'Status', 'Basic Pay', 'Gross Pay', 'Deductions', 'Net Pay'].map(h => (
                          <th key={h} className="px-4 py-3 text-center font-semibold whitespace-nowrap">{h}</th>
                        ))
                    }
                  </tr>
                </thead>
                <tbody>
                  {filteredPayroll.map((r, i) => (
                    <tr key={r.payrollId}
                      className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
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
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${statusBadge(r.status)}`}>{r.status}</span>
                      </td>
                      <td className="px-4 py-3 text-center">₱{r.basicPay?.toFixed(2)}</td>
                      <td className="px-4 py-3 text-center text-green-700 font-medium">₱{r.grossPay?.toFixed(2)}</td>
                      <td className="px-4 py-3 text-center text-red-600">₱{r.totalDeductions?.toFixed(2)}</td>
                      <td className="px-4 py-3 text-center text-blue-700 font-bold">₱{r.netPay?.toFixed(2)}</td>
                    </tr>
                  ))}
                  {filteredPayroll.length === 0 && !loading && (
                    <tr><td colSpan={isEmployee ? 7 : 9} className="text-center text-gray-400 italic py-10">
                      {startDate && endDate ? 'No records found for this period.' : 'Select a date range to load data.'}
                    </td></tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* ── Attendance Tab ───────────────────────────────────────────────────── */}
      {activeTab === 'attendance' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
          {loading ? (
            <div className="text-center text-gray-400 py-12">Loading...</div>
          ) : (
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
                {attendRows.map((r, i) => (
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
              </tbody>
            </table>
          )}
        </div>
      )}
    </Layout>
  )
}