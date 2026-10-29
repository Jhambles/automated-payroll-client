import { useState, useEffect, useRef, Fragment } from 'react'
import { getEmployees } from '../services/employeeService'
import { getDepartments } from '../services/departmentService'
import { getPositions } from '../services/positionService'
import { manualAttendanceEntry } from '../services/attendanceService'

// Manual equivalent of the Excel/xls upload — same backend validation and
// duplicate handling, just entered by hand instead of via a file. Supports
// two modes:
//   - Single: one record at a time, form resets after each Save so the
//     admin can move straight to the next employee.
//   - Multiple: a small editable grid, several rows built up and submitted
//     together with "Save all". Each row still goes through the exact same
//     manual-entry endpoint as Single mode — this is purely a frontend
//     loop over that same call, not a separate bulk backend path.
//
// Department/Position are FILTERS to narrow the Employee dropdown in either
// mode, not part of the submitted record — they persist across saves (and
// across the mode switch) so an admin can keep working through the same
// department/position without re-picking those filters every time.
export default function ManualEntryModal({ onClose, onSaved }) {
  const [mode, setMode] = useState('single') // 'single' | 'multi'

  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [positions, setPositions] = useState([])

  const [filterDeptId, setFilterDeptId] = useState('')
  const [filterPositionId, setFilterPositionId] = useState('')

  // ── Single-entry mode state ────────────────────────────────────────────
  const [employeeId, setEmployeeId] = useState('')
  const [date, setDate] = useState('')
  const [timeIn, setTimeIn] = useState('')
  const [timeOut, setTimeOut] = useState('')
  const [status, setStatus] = useState('')
  const [pendingDuplicate, setPendingDuplicate] = useState(null)

  // ── Multi-row mode state ────────────────────────────────────────────────
  const rowIdRef = useRef(0)
  const blankRow = (prefillDate = '') => ({
    id: ++rowIdRef.current,
    employeeId: '', date: prefillDate, timeIn: '', timeOut: '', status: '',
    error: '', isDuplicate: false, saving: false
  })
  const [rows, setRows] = useState(() => [blankRow()])

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  // Running list of what's been saved this session, shown inline so an
  // admin doing several records in a row can see their own progress —
  // shared between both modes.
  const [savedThisSession, setSavedThisSession] = useState([])

  useEffect(() => {
    getEmployees().then(r => setEmployees(r.data || [])).catch(console.error)
    getDepartments().then(r => setDepartments(r.data || [])).catch(console.error)
    getPositions().then(r => setPositions(r.data || [])).catch(console.error)
  }, [])

  // Position options narrow to the selected department; if the department
  // changes, drop a position selection that no longer belongs to it.
  // Uses p.department?.departmentId (nested), matching the same access
  // pattern already used for this exact data shape elsewhere in the app
  // (see AttendanceList.jsx's own dept/position filter narrowing).
  const filteredPositions = filterDeptId
    ? positions.filter(p => String(p.department?.departmentId) === String(filterDeptId))
    : positions

  // Shared by filteredEmployees (both modes' dropdowns) and the stale-row
  // cleanup below, so the two can never disagree about what "matches".
  const employeeMatchesFilters = (emp, deptVal, posVal) => {
    if (deptVal && String(emp?.position?.department?.departmentId) !== String(deptVal)) return false
    if (posVal && String(emp?.positionId) !== String(posVal)) return false
    return true
  }

  const filteredEmployees = employees.filter(e => employeeMatchesFilters(e, filterDeptId, filterPositionId))

  // When Department/Position changes, a multi-row grid row whose selected
  // employee falls outside the new filter would otherwise keep that
  // employeeId in state even though its <select> visually reverts to the
  // blank placeholder (there's no longer a matching <option> to display) —
  // silently submitting the WRONG, invisible employee on Save if not
  // explicitly cleared here.
  const clearStaleRowEmployees = (deptVal, posVal) => {
    setRows(prev => prev.map(r => {
      if (!r.employeeId) return r
      const emp = employees.find(e => String(e.employeeId) === String(r.employeeId))
      return employeeMatchesFilters(emp, deptVal, posVal) ? r : { ...r, employeeId: '' }
    }))
  }

  const handleDeptChange = val => {
    setFilterDeptId(val)
    setEmployeeId('')
    let newPositionId = filterPositionId
    if (filterPositionId) {
      const stillValid = positions.some(p =>
        String(p.positionId) === String(filterPositionId) && String(p.department?.departmentId) === String(val))
      if (!val || !stillValid) { setFilterPositionId(''); newPositionId = '' }
    }
    clearStaleRowEmployees(val, newPositionId)
  }

  const handlePositionChange = val => {
    setFilterPositionId(val)
    setEmployeeId('')
    clearStaleRowEmployees(filterDeptId, val)
  }

  const employeeLabel = id => {
    const emp = employees.find(e => String(e.employeeId) === String(id))
    return emp ? `${emp.firstName} ${emp.lastName}` : `Employee #${id}`
  }

  // ── Single-entry submit ──────────────────────────────────────────────────
  const resetEntryFields = () => {
    setEmployeeId('')
    setDate('')
    setTimeIn('')
    setTimeOut('')
    setStatus('')
  }

  const submit = async (forceOverwrite = false) => {
    if (!employeeId || !date) { setError('Select an employee and a date.'); return }
    if (!timeIn && !timeOut && !status) {
      setError('Enter a Time In/Out, or mark Rest day or Absent.')
      return
    }
    setSubmitting(true); setError('')
    try {
      const payload = {
        employeeId: Number(employeeId),
        date,
        timeIn: timeIn || null,
        timeOut: timeOut || null,
        status: status || null,
        forceOverwrite
      }
      const res = await manualAttendanceEntry(payload)

      // The backend returns HTTP 200 with an Errors array for validation and
      // permission failures (e.g. employee outside your department scope),
      // not a 4xx status — so success can't be inferred from the request
      // merely not throwing. Without this check a denied/failed save would
      // still show as a green checkmark below.
      if (res.data.errors?.length > 0) {
        setError(res.data.errors.join(' '))
        return
      }

      if (res.data.hasDuplicates && !forceOverwrite) {
        setPendingDuplicate(payload)
        return
      }
      setPendingDuplicate(null)

      setSavedThisSession(prev => [{ name: employeeLabel(employeeId), date, warnings: res.data.warnings?.length ?? 0 }, ...prev])

      resetEntryFields()
      onSaved?.(res.data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = e => { e.preventDefault(); submit(false) }

  // ── Multi-row handlers ────────────────────────────────────────────────
  const addRow = () => {
    // New row inherits the previous row's date — batches are most often
    // several employees on the same day, so this saves a repeat pick while
    // still leaving Employee blank to force an explicit choice each time.
    const lastDate = rows[rows.length - 1]?.date || ''
    setRows(prev => [...prev, blankRow(lastDate)])
  }

  const removeRow = id => {
    setRows(prev => {
      const next = prev.filter(r => r.id !== id)
      return next.length > 0 ? next : [blankRow()]
    })
  }

  const updateRow = (id, field, value) => {
    setRows(prev => prev.map(r => r.id === id ? { ...r, [field]: value, error: '', isDuplicate: false } : r))
  }

  const saveAllRows = async () => {
    setSubmitting(true); setError('')
    let anySuccess = false
    const results = []

    for (const row of rows) {
      if (!row.employeeId || !row.date) {
        results.push({ ...row, error: 'Employee and date required.' })
        continue
      }
      if (!row.timeIn && !row.timeOut && !row.status) {
        results.push({ ...row, error: 'Enter a time, or mark Rest day/Absent.' })
        continue
      }
      try {
        const res = await manualAttendanceEntry({
          employeeId: Number(row.employeeId),
          date: row.date,
          timeIn: row.timeIn || null,
          timeOut: row.timeOut || null,
          status: row.status || null,
          forceOverwrite: false
        })
        if (res.data.errors?.length > 0) {
          results.push({ ...row, error: res.data.errors.join(' ') })
          continue
        }
        if (res.data.hasDuplicates) {
          results.push({ ...row, isDuplicate: true, error: '' })
          continue
        }
        anySuccess = true
        setSavedThisSession(prev => [{ name: employeeLabel(row.employeeId), date: row.date, warnings: res.data.warnings?.length ?? 0 }, ...prev])
        // successful rows are simply dropped — not pushed to `results`
      } catch (err) {
        results.push({ ...row, error: err.response?.data?.message || 'Failed to save.' })
      }
    }

    setRows(results.length > 0 ? results : [blankRow()])
    setSubmitting(false)
    if (anySuccess) onSaved?.()
  }

  const overwriteRow = async id => {
    const row = rows.find(r => r.id === id)
    if (!row) return
    setRows(prev => prev.map(r => r.id === id ? { ...r, saving: true } : r))
    try {
      const res = await manualAttendanceEntry({
        employeeId: Number(row.employeeId),
        date: row.date,
        timeIn: row.timeIn || null,
        timeOut: row.timeOut || null,
        status: row.status || null,
        forceOverwrite: true
      })
      if (res.data.errors?.length > 0) {
        setRows(prev => prev.map(r => r.id === id ? { ...r, saving: false, error: res.data.errors.join(' '), isDuplicate: false } : r))
        return
      }
      setSavedThisSession(prev => [{ name: employeeLabel(row.employeeId), date: row.date, warnings: res.data.warnings?.length ?? 0 }, ...prev])
      setRows(prev => {
        const next = prev.filter(r => r.id !== id)
        return next.length > 0 ? next : [blankRow()]
      })
      onSaved?.()
    } catch (err) {
      setRows(prev => prev.map(r => r.id === id ? { ...r, saving: false, error: err.response?.data?.message || 'Failed to save.' } : r))
    }
  }

  const switchMode = next => {
    setMode(next)
    setError('')
    setPendingDuplicate(null)
  }

  const inputCls = "w-full border border-gray-200 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-300"

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className={`bg-white rounded-2xl shadow-2xl w-full transition-all ${mode === 'multi' ? 'max-w-4xl' : 'max-w-md'}`}>
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <div>
            <h5 className="font-semibold text-gray-800 text-lg">Add attendance record</h5>
            {savedThisSession.length > 0 && (
              <p className="text-xs text-green-600 mt-0.5">
                {savedThisSession.length} saved this session
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        {/* Mode toggle */}
        <div className="px-6 pt-4 flex gap-1 bg-gray-50 mx-6 mt-4 rounded-lg p-1 w-fit">
          <button type="button" onClick={() => switchMode('single')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${mode === 'single' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
            Single entry
          </button>
          <button type="button" onClick={() => switchMode('multi')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${mode === 'multi' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
            Multiple rows
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>
        )}

        {/* Department / Position filters — shared by both modes, persist
            across saves and across the mode switch. Hidden during the
            overwrite-confirm sub-screen, where they'd float above a plain
            yes/no question with nothing to actually filter. */}
        {!(mode === 'single' && pendingDuplicate) && (
          <div className="grid grid-cols-2 gap-3 px-6 pt-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
              <select value={filterDeptId} onChange={e => handleDeptChange(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                <option value="">All departments</option>
                {departments.map(d => (
                  <option key={d.departmentId} value={d.departmentId}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Position</label>
              <select value={filterPositionId} onChange={e => handlePositionChange(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                <option value="">All positions</option>
                {filteredPositions.map(p => (
                  <option key={p.positionId} value={p.positionId}>{p.title}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {mode === 'single' ? (
          !pendingDuplicate ? (
            <form onSubmit={handleSubmit} className="px-6 py-5">
              <label className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
              <select value={employeeId} onChange={e => setEmployeeId(e.target.value)} required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-300">
                <option value="">
                  {filteredEmployees.length === 0 ? 'No employees match these filters' : 'Select employee...'}
                </option>
                {filteredEmployees.map(e => (
                  <option key={e.employeeId} value={e.employeeId}>{e.firstName} {e.lastName}</option>
                ))}
              </select>

              <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-300" />

              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Time In</label>
                  <input type="time" value={timeIn} onChange={e => setTimeIn(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Time Out</label>
                  <input type="time" value={timeOut} onChange={e => setTimeOut(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                </div>
              </div>
              <p className="text-xs text-gray-400 mb-3">
                Leave both blank only if marking Rest day or Absent below. A Time Out earlier than
                Time In is treated as an overnight shift ending the next day.
              </p>

              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={status} onChange={e => setStatus(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-1 focus:outline-none focus:ring-2 focus:ring-blue-300">
                <option value="">Normal worked day</option>
                <option value="REST DAY">Rest day</option>
                <option value="ABSENT">Absent</option>
              </select>
              <p className="text-xs text-gray-400 mb-4">
                Only Rest day / Absent need to be chosen here. Present, Late, and Half day are
                calculated automatically from the Time In/Out you enter above.
              </p>

              {savedThisSession.length > 0 && (
                <div className="mb-4 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 max-h-28 overflow-y-auto">
                  {savedThisSession.map((s, i) => (
                    <p key={i} className="text-xs text-gray-600 mb-1 last:mb-0 flex items-center gap-1.5">
                      <i className="bi bi-check-circle text-green-500"></i>
                      {s.name} — {s.date}
                      {s.warnings > 0 && <span className="text-yellow-600">({s.warnings} warning{s.warnings > 1 ? 's' : ''})</span>}
                    </p>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button type="button" onClick={onClose}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
                  {savedThisSession.length > 0 ? 'Done' : 'Cancel'}
                </button>
                <button type="submit" disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium">
                  {submitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          ) : (
            <div className="px-6 py-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-yellow-100 rounded-full flex items-center justify-center">
                  <i className="bi bi-exclamation-triangle text-yellow-500 text-lg"></i>
                </div>
                <p className="text-sm text-gray-600">
                  A record already exists for this employee on this date. Overwrite it?
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t">
                <button onClick={() => setPendingDuplicate(null)}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
                <button onClick={() => submit(true)} disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-yellow-500 hover:bg-yellow-600 disabled:opacity-40 text-white text-sm font-medium">
                  {submitting ? 'Overwriting...' : 'Overwrite'}
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="px-6 py-5">
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-xs min-w-max">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-2 py-2 text-left font-medium text-gray-500 w-48">Employee</th>
                    <th className="px-2 py-2 text-left font-medium text-gray-500 w-32">Date</th>
                    <th className="px-2 py-2 text-left font-medium text-gray-500 w-24">Time In</th>
                    <th className="px-2 py-2 text-left font-medium text-gray-500 w-24">Time Out</th>
                    <th className="px-2 py-2 text-left font-medium text-gray-500 w-32">Status</th>
                    <th className="px-2 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => (
                    <Fragment key={row.id}>
                      <tr className="border-t border-gray-100 align-top">
                        <td className="px-2 py-2">
                          <select value={row.employeeId} onChange={e => updateRow(row.id, 'employeeId', e.target.value)}
                            className={inputCls}>
                            <option value="">
                              {filteredEmployees.length === 0 ? 'No matches' : 'Select...'}
                            </option>
                            {filteredEmployees.map(e => (
                              <option key={e.employeeId} value={e.employeeId}>{e.firstName} {e.lastName}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <input type="date" value={row.date} onChange={e => updateRow(row.id, 'date', e.target.value)}
                            className={inputCls} />
                        </td>
                        <td className="px-2 py-2">
                          <input type="time" value={row.timeIn} onChange={e => updateRow(row.id, 'timeIn', e.target.value)}
                            className={inputCls} />
                        </td>
                        <td className="px-2 py-2">
                          <input type="time" value={row.timeOut} onChange={e => updateRow(row.id, 'timeOut', e.target.value)}
                            className={inputCls} />
                        </td>
                        <td className="px-2 py-2">
                          <select value={row.status} onChange={e => updateRow(row.id, 'status', e.target.value)}
                            className={inputCls}>
                            <option value="">Normal day</option>
                            <option value="REST DAY">Rest day</option>
                            <option value="ABSENT">Absent</option>
                          </select>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button type="button" onClick={() => removeRow(row.id)}
                            className="text-gray-300 hover:text-red-500" title="Remove row">
                            <i className="bi bi-x-lg"></i>
                          </button>
                        </td>
                      </tr>
                      {(row.error || row.isDuplicate) && (
                        <tr className="bg-white">
                          <td colSpan={6} className="px-2 pb-2 -mt-1">
                            {row.error && <p className="text-[11px] text-red-600">{row.error}</p>}
                            {row.isDuplicate && (
                              <p className="text-[11px] text-yellow-700 flex items-center gap-1.5">
                                <i className="bi bi-exclamation-triangle-fill"></i>
                                A record already exists for this employee on this date.
                                <button type="button" onClick={() => overwriteRow(row.id)} disabled={row.saving}
                                  className="underline font-medium hover:text-yellow-900">
                                  {row.saving ? 'Overwriting...' : 'Overwrite'}
                                </button>
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <button type="button" onClick={addRow}
              className="mt-3 text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1.5">
              <i className="bi bi-plus-lg"></i> Add row
            </button>

            {savedThisSession.length > 0 && (
              <div className="mt-4 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 max-h-28 overflow-y-auto">
                {savedThisSession.map((s, i) => (
                  <p key={i} className="text-xs text-gray-600 mb-1 last:mb-0 flex items-center gap-1.5">
                    <i className="bi bi-check-circle text-green-500"></i>
                    {s.name} — {s.date}
                    {s.warnings > 0 && <span className="text-yellow-600">({s.warnings} warning{s.warnings > 1 ? 's' : ''})</span>}
                  </p>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4 mt-4 border-t">
              <button type="button" onClick={onClose}
                className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
                {savedThisSession.length > 0 ? 'Done' : 'Cancel'}
              </button>
              <button type="button" onClick={saveAllRows} disabled={submitting}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium">
                {submitting ? 'Saving...' : `Save all (${rows.length})`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}