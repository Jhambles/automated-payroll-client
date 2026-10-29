import { useState } from 'react'
import { reviewAttendanceDay } from '../services/attendanceService'


export default function ReviewCell({
  employeeId, date, regularHours, overtimeHours, lateHours, status,
  needsReview, isReviewed, canReview, onReviewed
}) {
  const [editing, setEditing] = useState(false)
  const [reg, setReg] = useState(regularHours)
  const [ot, setOt] = useState(overtimeHours)
  const [late, setLate] = useState(lateHours ?? 0)
  const [st, setSt] = useState(status)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const openEditor = () => {
    setReg(regularHours)
    setOt(overtimeHours)
    setLate(lateHours ?? 0)
    setSt(status)
    setError('')
    setEditing(true)
  }

  // Late hours only makes sense when Status is LATE — otherwise it's a
  // contradiction (e.g. PRESENT with 2 late hours, or LATE with 0 late
  // hours). Switching status away from LATE auto-zeroes it rather than
  // leaving a stale number sitting in a now-disabled field.
  const handleStatusChange = value => {
    setSt(value)
    if (value !== 'LATE') setLate(0)
  }

  const submit = async () => {
    const regN = Number(reg), otN = Number(ot), lateN = Number(late)
    if ([regN, otN, lateN].some(n => Number.isNaN(n) || n < 0)) {
      setError('Hours must be valid, non-negative numbers.')
      return
    }
    if (st === 'LATE' && lateN <= 0) {
      setError('Late hours must be greater than 0 when Status is LATE.')
      return
    }
    // No reverse block here: the system's own computed suggestion can
    // legitimately show late hours on a HALFDAY (arrived late, only worked
    // one segment — tracked for visibility, not subtracted from pay), and
    // confirming that suggestion as-is must still work. The disabled input
    // below already prevents the clerk from newly TYPING a late-hours value
    // while status isn't LATE — this only guards a pre-existing legitimate
    // combination from being incorrectly rejected.
    setSaving(true); setError('')
    try {
      await reviewAttendanceDay({
        employeeId, date,
        regularHours: regN, overtimeHours: otN, lateHours: lateN,
        status: st
      })
      setEditing(false)
      onReviewed?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save review.')
    } finally {
      setSaving(false)
    }
  }

  if (!needsReview && !isReviewed) return null

  const badgeLabel = isReviewed ? 'Reviewed' : 'Needs review'
  const badgeIcon = isReviewed ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'
  const badgeColor = isReviewed
    ? 'bg-green-50 text-green-600 hover:bg-green-100'
    : 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'

  return (
    <span className="relative ml-1.5 inline-block">
      <button
        type="button"
        onClick={() => canReview && (editing ? setEditing(false) : openEditor())}
        title={isReviewed ? 'Confirmed — click to change' : undefined}
        className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap
          ${canReview ? `${badgeColor} cursor-pointer` : `${badgeColor} cursor-default`}`}>
        <i className={`bi ${badgeIcon}`}></i> {badgeLabel}
      </button>

      {editing && (
        <div className="absolute z-20 top-full mt-1 right-0 bg-white border border-gray-200 rounded-lg shadow-lg p-3 w-56 text-left">
          {error && <p className="text-xs text-red-600 mb-2">{error}</p>}
          <label className="block text-[11px] text-gray-500 mb-0.5">Regular hours</label>
          <input type="number" step="0.5" value={reg} onChange={e => setReg(e.target.value)}
            className="w-full border border-gray-200 rounded px-2 py-1 text-xs mb-2" />
          <label className="block text-[11px] text-gray-500 mb-0.5">Overtime hours</label>
          <input type="number" step="0.5" value={ot} onChange={e => setOt(e.target.value)}
            className="w-full border border-gray-200 rounded px-2 py-1 text-xs mb-2" />
          <label className="block text-[11px] text-gray-500 mb-0.5">Status</label>
          <select value={st} onChange={e => handleStatusChange(e.target.value)}
            className="w-full border border-gray-200 rounded px-2 py-1 text-xs mb-2">
            <option value="PRESENT">PRESENT</option>
            <option value="LATE">LATE</option>
            <option value="HALFDAY">HALFDAY</option>
            <option value="ABSENT">ABSENT</option>
            <option value="REST DAY">REST DAY</option>
          </select>
          <label className="block text-[11px] text-gray-500 mb-0.5">
            Late hours {st !== 'LATE' && <span className="text-gray-400">(only applies when Status is LATE)</span>}
          </label>
          <input type="number" step="0.5" value={late} disabled={st !== 'LATE'}
            onChange={e => setLate(e.target.value)}
            className="w-full border border-gray-200 rounded px-2 py-1 text-xs mb-3 disabled:bg-gray-100 disabled:text-gray-400" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)}
              className="px-2 py-1 text-xs rounded border border-gray-200 text-gray-600 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={submit} disabled={saving}
              className="px-2 py-1 text-xs rounded bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium">
              {saving ? 'Saving...' : isReviewed ? 'Update' : 'Confirm'}
            </button>
          </div>
        </div>
      )}
    </span>
  )
}