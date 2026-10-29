import axios from 'axios'

const BASE = '/api/attendances'

// Raw per-record Attendance-table rows for one employee — used to derive
// "currently clocked in?" state (a record with clockIn set and clockOut
// null), not the computed AttendanceLog-based summary the main table shows.
export const getEmployeeAttendanceRecords = (employeeId) => axios.get(`${BASE}/employee/${employeeId}`)

export const clockIn  = (employeeId) => axios.post(`${BASE}/clock-in/${employeeId}`)
export const clockOut = (employeeId) => axios.post(`${BASE}/clock-out/${employeeId}`)

// Everyone currently clocked in, for the admin punch panel — one query
// instead of one open-shift check per employee.
export const getOpenShifts = () => axios.get(`${BASE}/open-shifts`)

// Manual single-record entry — same backend logic/result shape as the bulk
// Excel/xls upload (AttendanceImportResultDto), so callers can reuse the
// same "Import Report" UI to show the outcome.
export const manualAttendanceEntry = (payload) => axios.post(`${BASE}/manual-entry`, payload)

// Confirm (or override) one employee's one day of computed attendance.
// payload: { employeeId, date, regularHours, overtimeHours, lateHours, status }
export const reviewAttendanceDay = (payload) => axios.post(`${BASE}/review`, payload)