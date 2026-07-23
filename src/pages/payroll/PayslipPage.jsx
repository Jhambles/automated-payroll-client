import { useEffect, useState } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import Layout from '../../components/Layout'
import { getPayslip, savePayslip } from '../../services/payrollService'
import { getUser } from '../../services/authService'

export default function PayslipPage() {
  const { employeeId }          = useParams()
  const [searchParams]          = useSearchParams()
  const navigate                = useNavigate()
  const user                    = getUser()
  const isSuperAdmin            = user?.systemRole === 'SUPER_ADMIN'

  const initWeekStart = searchParams.get('weekStart') || getDefaultWeek().weekStart
  const initWeekEnd   = searchParams.get('weekEnd')   || getDefaultWeek().weekEnd

  const [data, setData]         = useState(null)
  const [loading, setLoading]   = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [earnings, setEarnings] = useState([])
  const [deductions, setDeductions] = useState([])
  const [basicPay, setBasicPay] = useState(0)
  const [success, setSuccess]   = useState('')
  const [error, setError]       = useState('')
  const [weekStart, setWeekStart] = useState(initWeekStart)
  const [weekEnd, setWeekEnd]     = useState(initWeekEnd)

useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const res = await getPayslip(employeeId, weekStart, weekEnd)
        if (!cancelled) {
          setData(res.data)
          setBasicPay(res.data.basicPay)
          setEarnings(res.data.earnings.map(e => ({ ...e })))
          setDeductions(res.data.deductions.map(d => ({ ...d })))
        }
      } catch (err) { console.error(err) }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [employeeId, weekStart, weekEnd])

const navigateWeek = direction => {
  const [y, m, d] = weekStart.split('-').map(Number)
  const start     = new Date(y, m - 1, d + direction * 7)
  const end       = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
  const fmt = dt => `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`
  setWeekStart(fmt(start))
  setWeekEnd(fmt(end))
}

  const grossPay        = basicPay + earnings.reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const totalDeductions = deductions.reduce((s, d) => s + (Number(d.amount) || 0), 0)
  const netPay          = grossPay - totalDeductions

  const handleSave = async () => {
    setError('')
    try {
      await savePayslip(employeeId, {
        weekStart, weekEnd, basicPay,
        earnings:   earnings.map(e => ({ ...e, amount: Number(e.amount) })),
        deductions: deductions.map(d => ({ ...d, amount: Number(d.amount) }))
      })
      setSuccess(isSuperAdmin ? 'Payslip approved!' : 'Payslip generated!')
      setEditMode(false)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save.')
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
    doc.text(`Period: ${weekStart} to ${weekEnd}`, 14, 48)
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

    doc.save(`payslip_${data.employeeName}_${weekStart}.pdf`)
  }

  const statusBadge = status => {
    const map = { PRESENT: 'bg-green-100 text-green-700', LATE: 'bg-blue-100 text-blue-700',
      HALFDAY: 'bg-yellow-100 text-yellow-700', ABSENT: 'bg-red-100 text-red-600' }
    return map[status] ?? 'bg-gray-100 text-gray-500'
  }

  if (loading) return <Layout><div className="text-center text-gray-400 py-20">Loading payslip...</div></Layout>
  if (!data)   return <Layout><div className="text-center text-red-500 py-20">Failed to load payslip.</div></Layout>

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center gap-4 mb-6 flex-wrap">
        <button onClick={() => navigate('/payroll')}
          className="border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm px-3 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-arrow-left"></i> Back
        </button>
        <h2 className="text-2xl font-semibold text-blue-600">
          Payslip — {data.employeeName}
        </h2>
        <div className="ml-auto flex gap-2">
          <button onClick={() => navigateWeek(-1)}
            className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm px-3 py-2 rounded-lg transition">
            <i className="bi bi-chevron-left"></i> Prev Week
          </button>
          <button onClick={() => navigateWeek(1)}
            className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm px-3 py-2 rounded-lg transition">
            Next Week <i className="bi bi-chevron-right"></i>
          </button>
          <button onClick={handleExportPDF}
            className="border border-red-500 text-red-500 hover:bg-red-50 text-sm px-3 py-2 rounded-lg transition">
            <i className="bi bi-file-earmark-pdf"></i> PDF
          </button>
        </div>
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

      {/* Employee Info */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 mb-6">
        <div className="grid grid-cols-4 gap-4 text-sm">
          <div><p className="text-gray-400">Employee</p><p className="font-semibold">{data.employeeName}</p></div>
          <div><p className="text-gray-400">Position</p><p className="font-semibold">{data.position}</p></div>
          <div><p className="text-gray-400">Department</p><p className="font-semibold">{data.department}</p></div>
          <div><p className="text-gray-400">Hourly Rate</p><p className="font-semibold">₱{data.hourlyRate?.toFixed(2)}</p></div>
          <div><p className="text-gray-400">Pay Period</p><p className="font-semibold">{weekStart} — {weekEnd}</p></div>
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

      {/* Attendance Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto mb-6">
        <div className="px-4 py-3 border-b">
          <h3 className="font-semibold text-gray-700">Attendance Summary</h3>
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
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Earnings & Deductions */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden mb-6">
        <div className="flex justify-between items-center px-4 py-3 border-b">
          <h3 className="font-semibold text-gray-700">Earnings & Deductions</h3>
          <button onClick={() => setEditMode(!editMode)}
            className={`text-sm px-4 py-1.5 rounded-lg font-medium transition
              ${editMode ? 'bg-gray-500 hover:bg-gray-600 text-white' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}>
            <i className={`bi ${editMode ? 'bi-x-circle' : 'bi-pencil-square'}`}></i>
            {editMode ? ' Cancel Edit' : ' Enable Edit'}
          </button>
        </div>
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
            {/* Basic Pay row */}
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
                  <input type="number" step="0.01" value={deductions[0].amount}
                    onChange={e => setDeductions(ds => ds.map((d, i) => i === 0 ? { ...d, amount: e.target.value } : d))}
                    readOnly={!editMode}
                    className={`w-32 text-center border rounded px-2 py-1 text-sm
                      ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`} />
                )}
              </td>
            </tr>

            {/* Remaining earnings & deductions */}
            {Array.from({ length: Math.max(earnings.length, deductions.length - 1) }).map((_, idx) => (
              <tr key={idx} className="border-t">
                <td className="px-4 py-2 text-center">{earnings[idx]?.name ?? '—'}</td>
                <td className="px-4 py-2 text-center">
                  {earnings[idx] && (
                    <input type="number" step="0.01" value={earnings[idx].amount}
                      onChange={e => setEarnings(es => es.map((en, i) => i === idx ? { ...en, amount: e.target.value } : en))}
                      readOnly={!editMode}
                      className={`w-32 text-center border rounded px-2 py-1 text-sm
                        ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`} />
                  )}
                </td>
                <td className="px-4 py-2 text-center">{deductions[idx + 1]?.name ?? '—'}</td>
                <td className="px-4 py-2 text-center">
                  {deductions[idx + 1] && (
                    <input type="number" step="0.01" value={deductions[idx + 1].amount}
                      onChange={e => setDeductions(ds => ds.map((d, i) => i === idx + 1 ? { ...d, amount: e.target.value } : d))}
                      readOnly={!editMode}
                      className={`w-32 text-center border rounded px-2 py-1 text-sm
                        ${editMode ? 'border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300' : 'border-transparent bg-transparent'}`} />
                  )}
                </td>
              </tr>
            ))}

            {/* Totals */}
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
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button onClick={handleSave}
          className={`text-white text-sm font-medium px-6 py-2.5 rounded-lg flex items-center gap-2 transition
            ${isSuperAdmin ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
          <i className={`bi ${isSuperAdmin ? 'bi-check-circle' : 'bi-save'}`}></i>
          {isSuperAdmin ? 'Approve' : 'Generate'}
        </button>
      </div>
    </Layout>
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