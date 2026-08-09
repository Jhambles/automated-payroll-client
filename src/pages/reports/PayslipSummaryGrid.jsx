// Card-style payslip summary — one card per employee's saved payroll for
// the currently selected range, dynamically listing whatever
// earnings/deductions that employee actually has (no fixed template).
// Meant for reviewing/printing a batch of payslips at a glance.
export default function PayslipSummaryGrid({ rows, loading, isSuperAdmin, onDeleteClick }) {
  const formatCutoff = (weekStart, weekEnd) => {
    if (!weekStart || !weekEnd) return ''
    const s = new Date(weekStart)
    const e = new Date(weekEnd)
    const monthNames = ['January','February','March','April','May','June',
      'July','August','September','October','November','December']
    const sameMonth = s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()
    if (sameMonth) {
      return `${monthNames[s.getMonth()]} ${s.getDate()}-${e.getDate()}, ${s.getFullYear()}`
    }
    return `${weekStart} — ${weekEnd}`
  }

  const handlePrint = () => window.print()

  if (loading) {
    return <div className="text-center text-gray-400 py-12">Loading...</div>
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm text-center text-gray-400 italic py-16">
        No saved payslips found for this period. (Preview/pending rows aren't shown here — only actual generated or approved payroll.)
      </div>
    )
  }

  return (
    <div>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #payslip-summary-print-area, #payslip-summary-print-area * { visibility: visible; }
          #payslip-summary-print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .no-print { display: none !important; }

          /* Force exactly 3 columns on print regardless of Tailwind's
             responsive breakpoints (which don't reliably match the print
             viewport width) — this is what actually fixes the 1-per-row
             layout seen when printing. */
          #payslip-summary-print-area {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 6px !important;
          }

          /* Shrink everything so 3 cards comfortably fit across the page
             width without overflowing or wrapping oddly. */
          .payslip-card {
            font-size: 8px !important;
            page-break-inside: avoid;
          }
          .payslip-card .card-header { padding: 4px 6px !important; }
          .payslip-card .card-row { padding: 1px 6px !important; }
          .payslip-card .card-total { padding: 2px 6px !important; }

          @page {
            size: landscape;
            margin: 8mm;
          }
        }
      `}</style>

      <div className="flex justify-end mb-3 no-print">
        <button onClick={handlePrint}
          className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-printer"></i> Print
        </button>
      </div>

      <div id="payslip-summary-print-area" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {rows.map((r, idx) => (
          <div key={`${r.employeeId}_${r.weekStart}`}
            className="payslip-card border border-lime-400 rounded-lg overflow-hidden break-inside-avoid text-xs relative">
            {isSuperAdmin && r.payrollId > 0 && (
              <button onClick={() => onDeleteClick(r)}
                title="Delete this payroll"
                className="no-print absolute top-2 right-2 bg-white/90 border border-red-300 text-red-600 hover:bg-red-50 rounded px-1.5 py-0.5 text-[11px] z-10">
                <i className="bi bi-trash"></i>
              </button>
            )}
            <div className="card-header bg-lime-300 px-3 py-2">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-bold text-gray-800">{r.department}</p>
                  <p className="text-gray-700">CUT OFF: {formatCutoff(r.weekStart, r.weekEnd)}</p>
                  <p className="text-gray-800 font-semibold">NAME: {r.employeeName}</p>
                </div>
                <span className="text-gray-600 font-bold">{idx + 1}</span>
              </div>
            </div>

            <div className="grid grid-cols-2">
              <div className="border-r border-lime-300">
                <div className="card-row bg-lime-200 px-2 py-1 font-semibold text-gray-700 text-center">EARNINGS</div>
                <div className="card-row px-2 py-1 flex justify-between border-b border-gray-100">
                  <span>Basic Pay</span>
                  <span>{r.basicPay?.toFixed(2)}</span>
                </div>
                {(r.earnings || []).map((e, i) => (
                  <div key={i} className="card-row px-2 py-1 flex justify-between border-b border-gray-100">
                    <span className="truncate pr-1">{e.name}</span>
                    <span>{e.amount.toFixed(2)}</span>
                  </div>
                ))}
                <div className="card-total bg-lime-100 px-2 py-1 flex justify-between font-bold border-t border-lime-300">
                  <span>Gross Pay</span>
                  <span>{r.grossPay?.toFixed(2)}</span>
                </div>
              </div>

              <div>
                <div className="card-row bg-lime-200 px-2 py-1 font-semibold text-gray-700 text-center">DEDUCTIONS</div>
                {(r.deductions || []).length === 0 && (
                  <div className="card-row px-2 py-1 text-gray-400 italic">—</div>
                )}
                {(r.deductions || []).map((d, i) => (
                  <div key={i} className="card-row px-2 py-1 flex justify-between border-b border-gray-100">
                    <span className="truncate pr-1">{d.name}</span>
                    <span>{d.amount.toFixed(2)}</span>
                  </div>
                ))}
                <div className="card-row px-2 py-1 flex justify-between border-t border-b border-gray-100 text-gray-600">
                  <span>Sub-total</span>
                  <span>{r.totalDeductions?.toFixed(2)}</span>
                </div>
                <div className="card-total bg-lime-100 px-2 py-1 flex justify-between font-bold border-t border-lime-300">
                  <span>Net Pay</span>
                  <span>{r.netPay?.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}