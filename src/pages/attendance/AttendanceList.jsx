import { useState, useRef, useEffect } from 'react'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import Layout from '../../components/Layout'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'
import ManualEntryModal from '../../components/ManualEntryModal'
import ReviewCell from '../../components/ReviewCell'
import { getDepartments } from '../../services/departmentService'
import { getPositions } from '../../services/positionService'
import { getUser } from '../../services/authService'

export default function AttendanceList() {
  const today        = new Date()
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)
  const currentUser  = getUser()
  const isEmployee   = currentUser?.systemRole === 'EMPLOYEE'

  const [summaries, setSummaries]         = useState([])
  const [loading, setLoading]             = useState(false)
  const [dateRange, setDateRange]         = useState([firstOfMonth, today])
  const [startDate, endDate]              = dateRange
  const [showUpload, setShowUpload]       = useState(false)
  const [uploading, setUploading]         = useState(false)
  const [success, setSuccess]             = useState('')
  const [error, setError]                 = useState('')
  const [page, setPage]                   = useState(1)
  const [importResult, setImportResult]   = useState(null)
  const [showReport, setShowReport]       = useState(false)
  const [showOverwrite, setShowOverwrite] = useState(false)
  const [pendingFile, setPendingFile]     = useState(null)
  const [showManualEntry, setShowManualEntry] = useState(false)
  const fileRef                           = useRef(null)
  const hasFetched                        = useRef(false)
  const pageSize                          = 40

  // Dept/position filters — multi-select, only used by admins/clerks/site admins
  const [departments, setDepartments]       = useState([])
  const [positions, setPositions]           = useState([])
  const [filterDeptIds, setFilterDeptIds]         = useState([])
  const [filterPositionIds, setFilterPositionIds] = useState([])

  const toYMD = d => d?.toISOString().split('T')[0]

  useEffect(() => {
    if (!isEmployee) {
      // Both now correctly scoped server-side: Clerk/SiteAdmin only see
      // departments/positions they actually manage.
      getDepartments().then(r => setDepartments(r.data)).catch(console.error)
      getPositions().then(r => setPositions(r.data)).catch(console.error)
    }
  }, [isEmployee])

  const fetchAttendance = async (from, to, deptIds = filterDeptIds, posIds = filterPositionIds) => {
    if (!from || !to) return
    setLoading(true)
    try {
      const token  = localStorage.getItem('token')
      const params = new URLSearchParams({ from: toYMD(from), to: toYMD(to) })
      if (!isEmployee) {
        deptIds.forEach(id => params.append('departmentIds', id))
        posIds.forEach(id => params.append('positionIds', id))
      }
      const res  = await fetch(`/api/attendances?${params.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } })
      const data = await res.json()
      setSummaries(Array.isArray(data) ? data : [])
      setPage(1)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!hasFetched.current && startDate && endDate) {
      hasFetched.current = true
      fetchAttendance(startDate, endDate)
    }
  })

  const handleDateChange = update => {
    setDateRange(update)
    if (update[0] && update[1]) fetchAttendance(update[0], update[1])
  }

  const handleDeptFilterChange = newDeptIds => {
    setFilterDeptIds(newDeptIds)
    // Narrow position selection to only positions still valid for the new dept set
    const stillValid = filterPositionIds.filter(pid => {
      const p = positions.find(p => String(p.positionId) === String(pid))
      return newDeptIds.length === 0 || newDeptIds.includes(p?.department?.departmentId)
    })
    setFilterPositionIds(stillValid)
    fetchAttendance(startDate, endDate, newDeptIds, stillValid)
  }

  const handlePositionFilterChange = newPosIds => {
    setFilterPositionIds(newPosIds)
    fetchAttendance(startDate, endDate, filterDeptIds, newPosIds)
  }

  const filteredPositions = filterDeptIds.length === 0
    ? positions
    : positions.filter(p => filterDeptIds.includes(p.department?.departmentId))

  const doUpload = async (file, forceOverwrite = false, preview = false) => {
    const token    = localStorage.getItem('token')
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(
      `/api/attendances/upload?forceOverwrite=${forceOverwrite}&preview=${preview}`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData }
    )
    return res.json()
  }

  // Selecting a file now previews it first — nothing is written yet.
  // Confirming from the preview (handleConfirmFromPreview, below) is what
  // actually commits. Reuses the existing pendingFile/importResult/
  // showReport state rather than adding parallel preview-only state: the
  // Report modal renders differently based on importResult.preview.
  const handleUpload = async e => {
    e.preventDefault()
    const file = fileRef.current?.files[0]
    if (!file) return
    setUploading(true); setError('')
    try {
      const result = await doUpload(file, false, true)
      if (result.message) { setError('❌ ' + result.message); setShowUpload(false); return }
      setImportResult(result)
      setPendingFile(file)
      setShowUpload(false)
      setShowReport(true)
    } catch (err) {
      setError('❌ Preview failed: ' + err.message)
    } finally { setUploading(false) }
  }

  // Called from the preview screen's "Confirm Import" button — this is the
  // actual commit. If it turns out there are duplicates (same read the
  // preview already showed, re-checked fresh in case anything changed since
  // the preview was generated), falls through to the existing overwrite
  // confirmation flow exactly as a direct upload always has.
  const handleConfirmFromPreview = async () => {
    if (!pendingFile) return
    setUploading(true)
    try {
      const result = await doUpload(pendingFile, false, false)
      if (result.message) { setError('❌ ' + result.message); setShowReport(false); return }
      setImportResult(result)
      if (result.hasDuplicates) {
        setShowReport(false)
        setShowOverwrite(true)
        // pendingFile stays set — handleForceOverwrite (below) already uses it
      } else {
        setSuccess('')
        if (startDate && endDate) fetchAttendance(startDate, endDate)
        setPendingFile(null)
      }
    } catch (err) {
      setError('❌ Upload failed: ' + err.message)
    } finally { setUploading(false) }
  }

  const handleForceOverwrite = async () => {
    if (!pendingFile) return
    setUploading(true)
    try {
      const result = await doUpload(pendingFile, true)
      setImportResult(result); setShowOverwrite(false); setShowReport(true)
      if (startDate && endDate) fetchAttendance(startDate, endDate)
    } catch (err) { setError('❌ Overwrite failed: ' + err.message) }
    finally { setUploading(false); setPendingFile(null) }
  }

  // Manual entry now stays open after each save so an admin can add several
  // records in a row without losing the Department/Position filters — only
  // the per-record fields (employee, date, time, status) reset. The report
  // modal is skipped for individual saves (too heavy for a 1-row result);
  // the table just refreshes quietly in the background after each save.
  const handleManualEntrySaved = () => {
    if (startDate && endDate) fetchAttendance(startDate, endDate)
  }

  const handleManualEntryDone = () => {
    setShowManualEntry(false)
  }

  const handleDownloadTemplate = async () => {
    try {
      const token = localStorage.getItem('token')
      const res   = await fetch(`/api/attendances/template`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (!res.ok) { alert('Error: ' + await res.text()); return }
      saveAs(await res.blob(), 'attendance_template.xlsx')
    } catch (err) { alert('Download failed: ' + err.message) }
  }

  const handleExportExcel = async () => {
    const workbook = new ExcelJS.Workbook()
    const sheet    = workbook.addWorksheet('Attendance')
    sheet.columns  = [
      { header: 'Full Name',     key: 'employeeName',  width: 24 },
      { header: 'Morning In',    key: 'morningIn',     width: 14 },
      { header: 'Morning Out',   key: 'morningOut',    width: 14 },
      { header: 'Afternoon In',  key: 'afternoonIn',   width: 14 },
      { header: 'Afternoon Out', key: 'afternoonOut',  width: 14 },
      { header: 'Regular Hours', key: 'regularHours',  width: 14 },
      { header: 'OT Hours',      key: 'overtimeHours', width: 12 },
      { header: 'Total Hours',   key: 'totalHours',    width: 12 },
      { header: 'Log Date',      key: 'logDate',       width: 14 },
      { header: 'Status',        key: 'status',        width: 14 },
    ]
    if (!isEmployee) {
      sheet.columns.splice(1, 0,
        { header: 'Position',   key: 'position',   width: 18 },
        { header: 'Department', key: 'department', width: 18 },
      )
    }
    sheet.getRow(1).eachCell(cell => {
      cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }
      cell.font      = { color: { argb: 'FFFFFFFF' }, bold: true }
      cell.alignment = { horizontal: 'center' }
    })
    summaries.forEach(row => sheet.addRow({
      ...row,
      morningIn:    row.morningIn    ?? '—',
      morningOut:   row.morningOut   ?? '—',
      afternoonIn:  row.afternoonIn  ?? '—',
      afternoonOut: row.afternoonOut ?? '—',
      status:       row.isRestDay ? 'REST DAY' : (row.status ?? '—'),
    }))
    const buffer = await workbook.xlsx.writeBuffer()
    saveAs(new Blob([buffer]), `attendance_${toYMD(startDate)}_${toYMD(endDate)}.xlsx`)
  }

  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' })
    doc.setFontSize(14)
    doc.text('Attendance Report', 14, 15)
    doc.setFontSize(10)
    doc.text(`Period: ${toYMD(startDate)} to ${toYMD(endDate)}`, 14, 22)

    const head = isEmployee
      ? [['Full Name', 'Morning In', 'Morning Out', 'Afternoon In', 'Afternoon Out',
          'Regular Hrs', 'OT Hrs', 'Total Hrs', 'Log Date', 'Status']]
      : [['Full Name', 'Position', 'Department', 'Morning In', 'Morning Out',
          'Afternoon In', 'Afternoon Out', 'Regular Hrs', 'OT Hrs', 'Total Hrs', 'Log Date', 'Status']]

    const body = summaries.map(r => isEmployee
      ? [r.employeeName, r.morningIn ?? '—', r.morningOut ?? '—',
         r.afternoonIn ?? '—', r.afternoonOut ?? '—',
         r.regularHours, r.overtimeHours, r.totalHours,
         r.logDate, r.isRestDay ? 'REST DAY' : (r.status ?? '—')]
      : [r.employeeName, r.position ?? '—', r.department ?? '—',
         r.morningIn ?? '—', r.morningOut ?? '—',
         r.afternoonIn ?? '—', r.afternoonOut ?? '—',
         r.regularHours, r.overtimeHours, r.totalHours,
         r.logDate, r.isRestDay ? 'REST DAY' : (r.status ?? '—')]
    )

    autoTable(doc, {
      startY: 28, head, body,
      headStyles:         { fillColor: [37, 99, 235] },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      styles:             { fontSize: 7, halign: 'center' },
    })
    doc.save(`attendance_${toYMD(startDate)}_${toYMD(endDate)}.pdf`)
  }

  const statusBadge = (status, isRestDay) => {
    if (isRestDay) return 'bg-purple-100 text-purple-700'
    return ({
      PRESENT: 'bg-green-100 text-green-700',
      LATE:    'bg-blue-100 text-blue-700',
      HALFDAY: 'bg-yellow-100 text-yellow-700',
      ABSENT:  'bg-red-100 text-red-600',
    }[status] ?? 'bg-gray-100 text-gray-500')
  }

  const paginated  = summaries.slice((page - 1) * pageSize, page * pageSize)
  const totalPages = Math.max(1, Math.ceil(summaries.length / pageSize))

  return (
    <Layout>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">
          {isEmployee ? 'My Attendance' : 'Attendance'}
        </h2>
        {!isEmployee && (
          <div className="flex gap-2">
            <button onClick={() => setShowManualEntry(true)}
              className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
              <i className="bi bi-plus-lg"></i> Add record
            </button>
            <button onClick={handleDownloadTemplate}
              className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
              <i className="bi bi-download"></i> Template
            </button>
            <button onClick={() => { setShowUpload(true); setError('') }}
              className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
              <i className="bi bi-upload"></i> Upload
            </button>
          </div>
        )}
      </div>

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

      {/* Filters + Export */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex items-center gap-2">
          <i className="bi bi-calendar3 text-gray-400"></i>
          <DatePicker selectsRange startDate={startDate} endDate={endDate}
            onChange={handleDateChange} dateFormat="yyyy-MM-dd"
            placeholderText="Select date range"
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 w-64" />
        </div>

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
          </>
        )}

        <button onClick={handleExportExcel} disabled={summaries.length === 0}
          className="border border-green-600 text-green-600 hover:bg-green-50 disabled:opacity-40 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-file-earmark-excel"></i> Excel
        </button>
        <button onClick={handleExportPDF} disabled={summaries.length === 0}
          className="border border-red-500 text-red-500 hover:bg-red-50 disabled:opacity-40 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-file-earmark-pdf"></i> PDF
        </button>
        <span className="text-gray-400 text-sm ml-auto">
          {summaries.length} record{summaries.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm min-w-max">
            <thead className="bg-blue-600 text-white">
              <tr>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Full Name</th>
                {!isEmployee && <>
                  <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Position</th>
                  <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Department</th>
                </>}
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Morning In</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Morning Out</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Afternoon In</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Afternoon Out</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Regular Hours</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">OT Hours</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Total Hours</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Log Date</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((row, i) => (
                <tr key={`${row.employeeId}-${row.logDate}-${i}`}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors
                    ${row.isRestDay ? 'bg-purple-50/40' : i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-4 py-3 text-center font-medium whitespace-nowrap">{row.employeeName}</td>
                  {!isEmployee && <>
                    <td className="px-4 py-3 text-center whitespace-nowrap">{row.position ?? '—'}</td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">{row.department ?? '—'}</td>
                  </>}
                  <td className="px-4 py-3 text-center">{row.morningIn    ?? '—'}</td>
                  <td className="px-4 py-3 text-center">{row.morningOut   ?? '—'}</td>
                  <td className="px-4 py-3 text-center">{row.afternoonIn  ?? '—'}</td>
                  <td className="px-4 py-3 text-center">{row.afternoonOut ?? '—'}</td>
                  <td className="px-4 py-3 text-center font-medium text-green-700">{row.regularHours}</td>
                  <td className="px-4 py-3 text-center font-medium text-orange-600">{row.overtimeHours}</td>
                  <td className="px-4 py-3 text-center font-bold text-blue-700">{row.totalHours}</td>
                  <td className="px-4 py-3 text-center whitespace-nowrap">{row.logDate}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-1 rounded text-xs font-semibold whitespace-nowrap ${statusBadge(row.status, row.isRestDay)}`}>
                      {row.isRestDay && <i className="bi bi-moon-stars mr-1"></i>}
                      {row.isRestDay ? 'REST DAY' : (row.status ?? '—')}
                    </span>
                    <ReviewCell
                      employeeId={row.employeeNumericId}
                      date={row.logDate}
                      regularHours={row.regularHours}
                      overtimeHours={row.overtimeHours}
                      lateHours={row.lateHours}
                      status={row.status}
                      needsReview={row.needsReview}
                      isReviewed={row.isReviewed}
                      canReview={!isEmployee}
                      onReviewed={() => startDate && endDate && fetchAttendance(startDate, endDate)}
                    />
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={isEmployee ? 9 : 12}
                    className="text-center text-gray-400 italic py-10">
                    No attendance records found for the selected period.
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
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
            className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Previous</button>
          {[...Array(totalPages)].map((_, i) => (
            <button key={i} onClick={() => setPage(i + 1)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${page === i + 1 ? 'bg-blue-600 text-white' : 'border hover:bg-gray-50'}`}>
              {i + 1}
            </button>
          ))}
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
            className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Next</button>
        </div>
      )}

      {/* Upload Modal — admins/clerks/site admins only */}
      {showUpload && !isEmployee && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg">Upload Attendance File</h5>
              <button onClick={() => setShowUpload(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <form onSubmit={handleUpload} className="px-6 py-5">
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Select File (.xlsx)</label>
                <input type="file" ref={fileRef} accept=".xls,.xlsx" required
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                <p className="text-xs text-gray-400 mt-2">
                  Add "REST DAY" in Column E for rest-day punches.
                  <button type="button" onClick={handleDownloadTemplate}
                    className="text-blue-500 underline ml-1">Download template</button>
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t">
                <button type="button" onClick={() => setShowUpload(false)}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={uploading}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium">
                  {uploading ? 'Reading file...' : 'Preview'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Overwrite Modal */}
      {showOverwrite && importResult && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            <div className="flex items-center gap-3 px-6 py-4 border-b">
              <div className="w-10 h-10 bg-yellow-100 rounded-full flex items-center justify-center">
                <i className="bi bi-exclamation-triangle text-yellow-500 text-lg"></i>
              </div>
              <h5 className="font-semibold text-gray-800 text-lg">Duplicate Records Found</h5>
            </div>
            <div className="px-6 py-4">
              <p className="text-sm text-gray-600 mb-3">These records already exist and will be replaced if you proceed.</p>
              <div className="max-h-48 overflow-y-auto border border-gray-100 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left">Employee</th>
                      <th className="px-3 py-2 text-left">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResult.duplicates?.map((d, i) => (
                      <tr key={i} className="border-t border-gray-100">
                        <td className="px-3 py-2">{d.employeeName}</td>
                        <td className="px-3 py-2">{d.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t">
              <button onClick={() => { setShowOverwrite(false); setPendingFile(null) }}
                className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={handleForceOverwrite} disabled={uploading}
                className="px-5 py-2 rounded-lg bg-yellow-500 hover:bg-yellow-600 disabled:opacity-40 text-white text-sm font-medium">
                {uploading ? 'Overwriting...' : 'Overwrite All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Report Modal */}
      {/* Import Report Modal */}
{showReport && importResult && (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
      <div className="flex justify-between items-center px-6 py-4 border-b">
        <div>
          <h5 className="font-semibold text-gray-800 text-lg">
            {importResult.preview ? 'Preview — Nothing Saved Yet' : 'Import Report'}
          </h5>
          {importResult.preview && (
            <p className="text-xs text-gray-500 mt-0.5">Review below, then confirm to actually save these records.</p>
          )}
        </div>
        <button onClick={() => { setShowReport(false); if (importResult.preview) setPendingFile(null) }}
          className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
      </div>
      <div className="px-6 py-5 max-h-[70vh] overflow-y-auto">
        <div className="grid grid-cols-4 gap-2 mb-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-green-700">{importResult.imported}</p>
            <p className="text-xs text-green-600 mt-1">{importResult.preview ? 'Will Import' : 'Imported'}</p>
          </div>
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-yellow-700">{importResult.overwritten}</p>
            <p className="text-xs text-yellow-600 mt-1">{importResult.preview ? 'Will Overwrite' : 'Overwritten'}</p>
          </div>
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-orange-600">{importResult.skipped ?? 0}</p>
            <p className="text-xs text-orange-500 mt-1">Skipped</p>
          </div>
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-red-600">{importResult.notFound?.length ?? 0}</p>
            <p className="text-xs text-red-500 mt-1">Not Found</p>
          </div>
        </div>

        {/* Preview mode's Skipped count includes duplicates that a real
            upload would instead route through the separate Overwrite
            confirmation modal — so the preview needs to show WHICH rows
            those are directly, rather than just a number with no detail. */}
        {importResult.duplicates?.length > 0 && (
          <div className="mb-3">
            <p className="text-xs font-semibold text-gray-600 mb-1">
              ⚠️ {importResult.preview ? 'Will be skipped as duplicates (unless overwritten)' : 'Duplicates'}:
            </p>
            <div className="bg-yellow-50 border border-yellow-100 rounded-lg px-3 py-2 max-h-32 overflow-y-auto">
              {importResult.duplicates.map((d, i) => (
                <p key={i} className="text-xs text-yellow-700 mb-1 last:mb-0">{d.employeeName} — {d.date}</p>
              ))}
            </div>
          </div>
        )}

        {importResult.errors?.length > 0 && (
          <div className="mb-3">
            <p className="text-xs font-semibold text-gray-600 mb-1">❌ Errors:</p>
            <div className="bg-red-50 rounded-lg px-3 py-2 max-h-32 overflow-y-auto">
              {importResult.errors.map((e, i) => <p key={i} className="text-xs text-red-600 mb-1 last:mb-0">{e}</p>)}
            </div>
          </div>
        )}

        {importResult.notFound?.length > 0 && (
          <div className="mb-3">
            <p className="text-xs font-semibold text-gray-600 mb-1">🔍 Not matched in system:</p>
            <div className="bg-red-50 rounded-lg px-3 py-2 max-h-28 overflow-y-auto">
              {importResult.notFound.map((n, i) => <p key={i} className="text-xs text-red-600 mb-1 last:mb-0">{n}</p>)}
            </div>
          </div>
        )}

        {/* FIX: warnings were being returned by the backend but never
            rendered anywhere — this is why rows silently "disappeared"
            with no visible explanation even though the API told you why. */}
        {importResult.warnings?.length > 0 && (
          <div className="mb-3">
            <p className="text-xs font-semibold text-gray-600 mb-1">⚠️ Warnings — review these rows:</p>
            <div className="bg-yellow-50 border border-yellow-100 rounded-lg px-3 py-2 max-h-40 overflow-y-auto">
              {importResult.warnings.map((w, i) => <p key={i} className="text-xs text-yellow-700 mb-1 last:mb-0">{w}</p>)}
            </div>
          </div>
        )}

        {importResult.details?.length > 0 && (
          <details className="mb-3">
            <summary className="text-xs font-semibold text-gray-600 mb-1 cursor-pointer select-none">
              📋 Row-by-row {importResult.preview ? 'preview' : 'detail'} ({importResult.details.length})
            </summary>
            <div className="bg-gray-50 rounded-lg px-3 py-2 max-h-40 overflow-y-auto mt-1">
              {importResult.details.map((d, i) => (
                <p key={i} className="text-xs text-gray-600 mb-1 last:mb-0">
                  {d.employeeName} — {d.date} — <span className="font-medium">{d.status}</span>: {d.message}
                </p>
              ))}
            </div>
          </details>
        )}

        {/* FIX: previously this only showed when imported > 0, so a run
            that produced only warnings/skips (imported === 0, no errors,
            no notFound) rendered a completely blank report with zero
            explanation — exactly the case you hit. Now every outcome has
            a matching message. */}
        {importResult.imported === 0 && importResult.overwritten === 0 &&
         !importResult.errors?.length && !importResult.notFound?.length &&
         !importResult.warnings?.length && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 text-sm text-gray-500">
            No rows were processed. The file may be empty or in an unrecognized format.
          </div>
        )}

        {importResult.imported === 0 && importResult.overwritten === 0 &&
         (importResult.warnings?.length > 0) &&
         !importResult.errors?.length && !importResult.notFound?.length && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3 text-sm text-yellow-700">
            ⚠️ Nothing was imported — every row was skipped. See warnings above for why.
          </div>
        )}

        {(importResult.imported > 0 || importResult.overwritten > 0) &&
         !importResult.errors?.length && !importResult.notFound?.length && (
          <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm text-green-700">
            {importResult.preview
              ? `✅ Ready to import${importResult.warnings?.length ? ' — check warnings above first' : ''}. Nothing has been saved yet.`
              : `✅ File processed${importResult.warnings?.length ? ' — check warnings above for rows that need review' : ' successfully'}.`}
          </div>
        )}
      </div>
      <div className="flex justify-end gap-3 px-6 py-4 border-t">
        {importResult.preview ? (
          <>
            <button onClick={() => { setShowReport(false); setPendingFile(null) }}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
            <button onClick={handleConfirmFromPreview} disabled={uploading}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium">
              {uploading ? 'Saving...' : 'Confirm Import'}
            </button>
          </>
        ) : (
          <button onClick={() => setShowReport(false)}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Done</button>
        )}
      </div>
    </div>
  </div>
)}
      {/* Manual entry modal — admins/clerks/site admins only */}
      {showManualEntry && !isEmployee && (
        <ManualEntryModal
          onClose={handleManualEntryDone}
          onSaved={handleManualEntrySaved}
        />
      )}
    </Layout>
  )
}