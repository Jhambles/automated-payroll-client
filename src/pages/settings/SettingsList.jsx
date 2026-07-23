import { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import { createSetting, updateSetting, getEarnings, getDeductions } from '../../services/settingsService'
import { getAllConfigs, saveConfig, deleteConfig } from '../../services/payslipConfigService'
import { getPositions } from '../../services/positionService'
import { getDepartments } from '../../services/departmentService'
import { getHolidays, getHolidayEarnings, createHoliday, updateHoliday, deleteHoliday } from '../../services/holidayService'

const PAY_PERIOD_OPTIONS = [
  { value: 'WEEKLY',  label: 'Weekly',  desc: 'Wednesday – Tuesday (HOURLY-basis positions)' },
  { value: 'MONTHLY', label: 'Monthly', desc: 'Semi-monthly cutoffs: 1st–15th and 16th–end of month (MONTHLY-basis positions)' },
]

const PERIOD_BADGE = {
  WEEKLY:  'bg-blue-100 text-blue-700',
  MONTHLY: 'bg-amber-100 text-amber-700',
}

export default function SystemConfig() {
  const [activeTab, setActiveTab] = useState('payslip')

  return (
    <Layout>
      <h2 className="text-2xl font-semibold text-blue-600 mb-6">System Configuration</h2>

      <div className="flex gap-1 border-b border-gray-200 mb-6">
        {[
          { id: 'payslip',  icon: 'bi-gear',           label: 'Payslip Configuration' },
          { id: 'holidays', icon: 'bi-calendar-event', label: 'Holidays' },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium border-b-2 transition
              ${activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            <i className={`bi ${tab.icon}`}></i> {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'payslip'  && <PayslipConfigTab />}
      {activeTab === 'holidays' && <HolidaysTab />}
    </Layout>
  )
}

// ── Payslip Configuration Tab ─────────────────────────────────────────────────
function PayslipConfigTab() {
  const [configs, setConfigs]         = useState([])
  const [earnings, setEarnings]       = useState([])
  const [deductions, setDeductions]   = useState([])
  const [positions, setPositions]     = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading]         = useState(true)
  const [refresh, setRefresh]         = useState(0)
  const [success, setSuccess]         = useState('')
  const [error, setError]             = useState('')
  const [showAddEarning,   setShowAddEarning]   = useState(false)
  const [showAddDeduction, setShowAddDeduction] = useState(false)
  const [showAddConfig,    setShowAddConfig]    = useState(false)
  const [editSetting,      setEditSetting]      = useState(null)
  const [editConfig,       setEditConfig]       = useState(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const [cfgRes, earnRes, dedRes, posRes, deptRes] = await Promise.all([
          getAllConfigs(), getEarnings(), getDeductions(), getPositions(), getDepartments()
        ])
        if (!cancelled) {
          setConfigs(cfgRes.data)
          setEarnings(earnRes.data)
          setDeductions(dedRes.data)
          setPositions(posRes.data)
          setDepartments(deptRes.data)
        }
      } catch (err) { console.error(err) }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [refresh])

  const handleDeleteConfig = async id => {
    if (!confirm('Delete this configuration?')) return
    await deleteConfig(id)
    setSuccess('Configuration deleted.')
    setRefresh(r => r + 1)
  }

  const openEditConfig = cfg => {
    setEditConfig({
      positionIds:   cfg.position?.positionId ? [cfg.position.positionId] : [],
      earningIds:    cfg.earnings?.map(e => e.id) ?? [],
      deductionIds:  cfg.deductions?.map(d => d.id) ?? [],
      departmentId:  cfg.department?.departmentId ?? cfg.position?.department?.departmentId ?? '',
      payPeriodType: cfg.payPeriodType ?? 'WEEKLY',
    })
    setShowAddConfig(true)
  }

  // Global = no position AND no department
  const globalConfig = configs.find(c => !c.position && !c.department)
  // Department-level configs (no specific position, but department set)
  const deptConfigs = configs.filter(c => !c.position && c.department)
  // Position-specific configs
  const posConfigs = configs.filter(c => c.position)

  const periodLabel = type => PAY_PERIOD_OPTIONS.find(p => p.value === type)?.label ?? type ?? 'Weekly'

  return (
    <div>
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

      <div className="flex justify-between items-center mb-4">
        <div className="flex gap-2">
          <button onClick={() => { setEditSetting(null); setShowAddEarning(true) }}
            className="bg-green-600 hover:bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
            <i className="bi bi-plus-circle"></i> Add Earning
          </button>
          <button onClick={() => { setEditSetting(null); setShowAddDeduction(true) }}
            className="bg-red-500 hover:bg-red-600 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
            <i className="bi bi-plus-circle"></i> Add Deduction
          </button>
        </div>
        <button onClick={() => { setEditConfig(null); setShowAddConfig(true) }}
          className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-plus-circle"></i> Add Configuration
        </button>
      </div>

      {/* Earnings & Deductions quick view */}
      {(earnings.length > 0 || deductions.length > 0) && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
              <i className="bi bi-arrow-up-circle text-green-600"></i> Earnings
            </h4>
            <div className="space-y-1">
              {earnings.map(e => (
                <div key={e.id} className="flex justify-between items-center py-1.5 px-2 rounded hover:bg-gray-50 group">
                  <span className="text-sm">{e.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">
                      {e.calculationType === 'Percentage'
                        ? `${e.value}%`
                        : e.value != null ? `₱${e.value.toFixed(2)}` : '—'}
                    </span>
                    <button onClick={() => { setEditSetting(e); setShowAddEarning(true) }}
                      className="opacity-0 group-hover:opacity-100 text-yellow-500 hover:text-yellow-600 text-xs transition">
                      <i className="bi bi-pencil"></i>
                    </button>
                  </div>
                </div>
              ))}
              {earnings.length === 0 && <p className="text-xs text-gray-400 italic">No earnings added yet.</p>}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
              <i className="bi bi-arrow-down-circle text-red-500"></i> Deductions
            </h4>
            <div className="space-y-1">
              {deductions.map(d => (
                <div key={d.id} className="flex justify-between items-center py-1.5 px-2 rounded hover:bg-gray-50 group">
                  <span className="text-sm">{d.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">
                      {d.calculationType === 'Percentage'
                        ? `${d.value}%`
                        : d.value != null ? `₱${d.value.toFixed(2)}` : '—'}
                    </span>
                    <button onClick={() => { setEditSetting(d); setShowAddDeduction(true) }}
                      className="opacity-0 group-hover:opacity-100 text-yellow-500 hover:text-yellow-600 text-xs transition">
                      <i className="bi bi-pencil"></i>
                    </button>
                  </div>
                </div>
              ))}
              {deductions.length === 0 && <p className="text-xs text-gray-400 italic">No deductions added yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* Global (all positions) config banner */}
      {globalConfig && (
        <div className="mb-4 bg-blue-50 border border-blue-200 rounded-xl p-4 flex justify-between items-center">
          <div>
            <p className="text-sm font-semibold text-blue-700 flex items-center gap-2">
              <i className="bi bi-globe"></i> Global Configuration (applies to all positions)
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PERIOD_BADGE[globalConfig.payPeriodType] ?? PERIOD_BADGE.WEEKLY}`}>
                {periodLabel(globalConfig.payPeriodType)}
              </span>
            </p>
            <div className="flex flex-wrap gap-1 mt-2">
              {globalConfig.earnings?.map(e => (
                <span key={e.id} className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">{e.name}</span>
              ))}
              {globalConfig.deductions?.map(d => (
                <span key={d.id} className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{d.name}</span>
              ))}
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => openEditConfig(globalConfig)}
              className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
              <i className="bi bi-pencil"></i> Edit
            </button>
            <button onClick={() => handleDeleteConfig(globalConfig.id)}
              className="bg-red-500 hover:bg-red-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
              <i className="bi bi-trash"></i> Delete
            </button>
          </div>
        </div>
      )}

      {/* Department-level configs */}
      {deptConfigs.length > 0 && (
        <div className="mb-4 space-y-2">
          {deptConfigs.map(cfg => (
            <div key={cfg.id} className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex justify-between items-center">
              <div>
                <p className="text-sm font-semibold text-teal-700 flex items-center gap-2">
                  <i className="bi bi-building"></i> {cfg.department?.name} (all positions in dept)
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PERIOD_BADGE[cfg.payPeriodType] ?? PERIOD_BADGE.WEEKLY}`}>
                    {periodLabel(cfg.payPeriodType)}
                  </span>
                </p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {cfg.earnings?.map(e => (
                    <span key={e.id} className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">{e.name}</span>
                  ))}
                  {cfg.deductions?.map(d => (
                    <span key={d.id} className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{d.name}</span>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => openEditConfig(cfg)}
                  className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                  <i className="bi bi-pencil"></i> Edit
                </button>
                <button onClick={() => handleDeleteConfig(cfg.id)}
                  className="bg-red-500 hover:bg-red-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                  <i className="bi bi-trash"></i> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Position-specific configs table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b bg-gray-50">
          <h3 className="font-semibold text-gray-700">Position-Specific Configurations</h3>
        </div>
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                {['Position', 'Department', 'Pay Period', 'Earnings', 'Deductions', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-center font-semibold text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {posConfigs.map((cfg, i) => (
                <tr key={cfg.id}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-4 py-3 text-center font-medium">{cfg.position?.title}</td>
                  <td className="px-4 py-3 text-center text-gray-500">{cfg.position?.department?.name ?? '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PERIOD_BADGE[cfg.payPeriodType] ?? PERIOD_BADGE.WEEKLY}`}>
                      {periodLabel(cfg.payPeriodType)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-wrap gap-1 justify-center">
                      {cfg.earnings?.length > 0
                        ? cfg.earnings.map(e => (
                            <span key={e.id} className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">{e.name}</span>
                          ))
                        : <span className="text-gray-400 text-xs italic">None</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-wrap gap-1 justify-center">
                      {cfg.deductions?.length > 0
                        ? cfg.deductions.map(d => (
                            <span key={d.id} className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{d.name}</span>
                          ))
                        : <span className="text-gray-400 text-xs italic">None</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEditConfig(cfg)}
                        className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-pencil"></i> Edit
                      </button>
                      <button onClick={() => handleDeleteConfig(cfg.id)}
                        className="bg-red-500 hover:bg-red-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-trash"></i> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {posConfigs.length === 0 && (
                <tr><td colSpan={6} className="text-center text-gray-400 italic py-10">
                  No position-specific configurations yet.
                </td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {showAddEarning && (
        <SettingFormModal
          title={editSetting ? 'Edit Earning' : 'Add Earning'}
          type="Earning"
          initial={editSetting}
          onClose={() => { setShowAddEarning(false); setEditSetting(null) }}
          onSave={async form => {
            if (editSetting) await updateSetting(editSetting.id, form)
            else             await createSetting(form)
            setShowAddEarning(false); setEditSetting(null)
            setSuccess(editSetting ? 'Earning updated.' : 'Earning added.')
            setRefresh(r => r + 1)
          }}
        />
      )}

      {showAddDeduction && (
        <SettingFormModal
          title={editSetting ? 'Edit Deduction' : 'Add Deduction'}
          type="Deduction"
          initial={editSetting}
          onClose={() => { setShowAddDeduction(false); setEditSetting(null) }}
          onSave={async form => {
            if (editSetting) await updateSetting(editSetting.id, form)
            else             await createSetting(form)
            setShowAddDeduction(false); setEditSetting(null)
            setSuccess(editSetting ? 'Deduction updated.' : 'Deduction added.')
            setRefresh(r => r + 1)
          }}
        />
      )}

      {showAddConfig && (
        <PayslipConfigModal
          initial={editConfig}
          positions={positions}
          departments={departments}
          earnings={earnings}
          deductions={deductions}
          onClose={() => { setShowAddConfig(false); setEditConfig(null) }}
          onSave={async form => {
            await saveConfig(form)
            setShowAddConfig(false); setEditConfig(null)
            setSuccess('Configuration saved.')
            setRefresh(r => r + 1)
          }}
        />
      )}
    </div>
  )
}

// ── Setting Form Modal ────────────────────────────────────────────────────────
function SettingFormModal({ title, type, initial, onClose, onSave }) {
  const [form, setForm] = useState({
    name:             initial?.name             ?? '',
    type,
    description:      initial?.description      ?? '',
    calculationType:  initial?.calculationType  ?? '',
    value:            initial?.value            ?? '',
    formula:          initial?.formula          ?? '',
    isActive:         initial?.isActive         ?? true,
    isRestDayPremium: initial?.isRestDayPremium ?? false,
  })
  const [error, setError] = useState('')

  const handleChange = e => {
    const { name, value, type: t, checked } = e.target
    setForm(f => ({ ...f, [name]: t === 'checkbox' ? checked : value }))
  }

  const handleSubmit = async e => {
    e.preventDefault(); setError('')
    try {
      await onSave({
        ...form,
        value:           form.value !== '' ? Number(form.value) : null,
        formula:         form.formula || null,
        description:     form.description || null,
        calculationType: form.calculationType || null,
      })
    } catch (err) { setError(err.response?.data?.message || 'Failed to save.') }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h5 className="font-semibold text-gray-800 text-lg">{title}</h5>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {error && <div className="bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input name="name" value={form.name} onChange={handleChange} required
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description <span className="text-gray-400">(optional)</span></label>
            <textarea name="description" value={form.description} onChange={handleChange} rows={2}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Calculation Type</label>
            <select name="calculationType" value={form.calculationType} onChange={handleChange}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
              <option value="">-- None --</option>
              <option value="Fixed">Fixed</option>
              <option value="Percentage">Percentage (% of Basic Pay)</option>
              <option value="Formula">Formula</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Value {form.calculationType === 'Percentage' ? '(%)' : '(₱)'}
            </label>
            <input name="value" value={form.value} onChange={handleChange} type="number" step="0.01" min="0"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          {form.calculationType === 'Formula' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Formula</label>
              <textarea name="formula" value={form.formula ?? ''} onChange={handleChange} rows={3}
                placeholder="e.g. basicPay * 0.045"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-300" />
              <div className="mt-2 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <p className="text-xs font-semibold text-gray-600 mb-1.5">Available variables:</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {[
                    ['basicPay',      'Basic pay for this period'],
                    ['hourlyRate',    'Effective hourly rate (HOURLY-basis)'],
                    ['regularHours',  'Total regular hours worked'],
                    ['otHours',       'Total overtime hours'],
                    ['monthlySalary', 'Monthly salary (MONTHLY-basis)'],
                    ['restDayHours',  'Total rest-day hours worked'],
                    ['value',         'The Value field above'],
                  ].map(([v, desc]) => (
                    <div key={v} className="flex items-start gap-1">
                      <code className="text-xs text-blue-700 font-mono bg-blue-50 px-1 rounded shrink-0">{v}</code>
                      <span className="text-xs text-gray-400">{desc}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 pt-2 border-t border-gray-200">
                  <p className="text-xs font-semibold text-gray-600 mb-1">Examples:</p>
                  <div className="space-y-1">
                    {[
                      ['basicPay * 0.045',               'SSS contribution (4.5%)'],
                      ['basicPay * 0.02',                'PhilHealth contribution (2%)'],
                      ['(basicPay * 0.01) + 200',        'Pag-IBIG (1% + ₱200 cap)'],
                      ['otHours * hourlyRate * 1.25',    'OT pay (125%)'],
                      ['monthlySalary * 0.045',          'SSS for monthly employees'],
                      ['regularHours * hourlyRate * 0.1','Late deduction (10%)'],
                    ].map(([ex, desc]) => (
                      <div key={ex} className="flex items-center gap-2">
                        <code className="text-xs text-green-700 font-mono bg-green-50 px-1.5 py-0.5 rounded">{ex}</code>
                        <span className="text-xs text-gray-400">— {desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {/* Live preview */}
              <FormulaPreview formula={form.formula} />
            </div>
          )}

          {type === 'Earning' && (
            <label className="flex items-start gap-3 p-3 border border-purple-200 bg-purple-50 rounded-lg cursor-pointer">
              <input type="checkbox" name="isRestDayPremium" checked={form.isRestDayPremium} onChange={handleChange}
                className="w-4 h-4 accent-purple-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-purple-700">Use as Rest Day Premium</p>
                <p className="text-xs text-purple-500 mt-0.5">
                  When an employee works on their rest day, hours are paid at <strong>Value%</strong> of their hourly rate using this earning (e.g. enter 130 for 130%).
                </p>
              </div>
            </label>
          )}

          <div className="flex items-center gap-2">
            <input type="checkbox" name="isActive" checked={form.isActive} onChange={handleChange} id="isActive" className="w-4 h-4" />
            <label htmlFor="isActive" className="text-sm text-gray-700">Active</label>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t">
            <button type="button" onClick={onClose}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
            <button type="submit"
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Save</button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Formula live preview ──────────────────────────────────────────────────────
// Lets SuperAdmin type in sample values and instantly see what the formula
// would compute, without having to run actual payroll first.
function FormulaPreview({ formula }) {
  const [sample, setSample] = useState({
    basicPay: 17500, hourlyRate: 85, regularHours: 96,
    otHours: 0, monthlySalary: 35000, restDayHours: 0, value: 0
  })
  const [result, setResult] = useState(null)
  const [err, setErr]       = useState('')

  const evaluate = () => {
    if (!formula?.trim()) { setErr('No formula entered.'); return }
    try {
      let expr = formula
        .replace(/basicPay/gi,      String(sample.basicPay))
        .replace(/hourlyRate/gi,    String(sample.hourlyRate))
        .replace(/regularHours/gi,  String(sample.regularHours))
        .replace(/otHours/gi,       String(sample.otHours))
        .replace(/monthlySalary/gi, String(sample.monthlySalary))
        .replace(/restDayHours/gi,  String(sample.restDayHours))
        .replace(/value/gi,         String(sample.value))

      // Safe eval using Function constructor — only arithmetic operators and digits remain
      if (/[^0-9+\-*/().\s]/.test(expr)) throw new Error('Formula contains unsupported characters after substitution.')
      const val = Function(`"use strict"; return (${expr})`)()
      setResult(Math.round(val * 100) / 100)
      setErr('')
    } catch (e) {
      setErr('Invalid formula: ' + e.message)
      setResult(null)
    }
  }

  const fields = [
    { key: 'basicPay',      label: 'Basic Pay' },
    { key: 'hourlyRate',    label: 'Hourly Rate' },
    { key: 'regularHours',  label: 'Regular Hours' },
    { key: 'otHours',       label: 'OT Hours' },
    { key: 'monthlySalary', label: 'Monthly Salary' },
    { key: 'restDayHours',  label: 'Rest Day Hours' },
    { key: 'value',         label: 'Value field' },
  ]

  return (
    <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
      <p className="text-xs font-semibold text-yellow-800 mb-2 flex items-center gap-1.5">
        <i className="bi bi-calculator"></i> Live Formula Preview — enter sample values
      </p>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {fields.map(f => (
          <div key={f.key} className="flex items-center gap-1.5">
            <label className="text-xs text-gray-500 w-28 shrink-0">{f.label}</label>
            <input
              type="number" step="any"
              value={sample[f.key]}
              onChange={e => setSample(s => ({ ...s, [f.key]: Number(e.target.value) }))}
              className="flex-1 border border-gray-200 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-yellow-400 w-0" />
          </div>
        ))}
      </div>
      <button type="button" onClick={evaluate}
        className="bg-yellow-500 hover:bg-yellow-600 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition flex items-center gap-1.5">
        <i className="bi bi-play-fill"></i> Calculate
      </button>
      {result !== null && !err && (
        <p className="mt-2 text-sm font-bold text-green-700">
          Result: ₱{result.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </p>
      )}
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
    </div>
  )
}

// ── Payslip Config Modal ──────────────────────────────────────────────────────
function PayslipConfigModal({ initial, positions, departments, earnings, deductions, onClose, onSave }) {
  const [selectedDept,   setSelectedDept]   = useState(initial?.departmentId ?? '')
  const [positionIds,    setPositionIds]    = useState(initial?.positionIds  ?? [])
  const [earningIds,     setEarningIds]     = useState(initial?.earningIds   ?? [])
  const [deductionIds,   setDeductionIds]   = useState(initial?.deductionIds ?? [])
  const [applyToAll,     setApplyToAll]     = useState(initial ? initial.positionIds?.length === 0 && !initial.departmentId : false)
  const [error, setError] = useState('')

  const filteredPositions = selectedDept
    ? positions.filter(p => p.department?.departmentId === Number(selectedDept))
    : positions

  // "Apply to entire department" = no specific positions chosen, but a department IS selected
  const applyToWholeDept = !applyToAll && selectedDept && positionIds.length === 0

  // ── Pay Period is now AUTO-DERIVED from the selected positions' Pay Basis ──────
  // HOURLY-basis positions → WEEKLY. MONTHLY-basis positions → MONTHLY (semi-monthly cutoffs).
  // This config screen no longer lets you pick a period manually — it always
  // follows what was set on the Position itself, so the two screens can't drift apart.
  const selectedPositionObjs = positions.filter(p => positionIds.includes(p.positionId))
  const basisSet = new Set(selectedPositionObjs.map(p => p.payBasis || 'HOURLY'))

  let derivedPeriodType = 'WEEKLY'
  let mixedBasisWarning = false

  if (applyToAll || (applyToWholeDept && filteredPositions.length > 0)) {
    // Global or whole-department: derive from whatever basis dominates the scope
    const scopePositions = applyToAll ? positions : filteredPositions
    const scopeBasisSet = new Set(scopePositions.map(p => p.payBasis || 'HOURLY'))
    if (scopeBasisSet.size > 1) mixedBasisWarning = true
    derivedPeriodType = scopePositions.some(p => p.payBasis === 'MONTHLY') && scopeBasisSet.size === 1
      ? 'MONTHLY' : 'WEEKLY'
  } else if (selectedPositionObjs.length > 0) {
    if (basisSet.size > 1) mixedBasisWarning = true
    derivedPeriodType = selectedPositionObjs[0]?.payBasis === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY'
  }

  const toggle = (list, setList, id) =>
    setList(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id])

  const handleDeptChange = deptId => {
    setSelectedDept(deptId)
    setPositionIds([]) // reset position selection when dept changes
  }

  const handleSubmit = async e => {
    e.preventDefault()
    if (!applyToAll && !selectedDept && positionIds.length === 0) {
      setError('Select at least one position, a department, or enable "Apply to all positions".')
      return
    }
    if (mixedBasisWarning) {
      setError('Selected positions mix Hourly and Monthly pay basis. Configure them separately — Hourly positions use Weekly periods, Monthly positions use semi-monthly cutoffs.')
      return
    }
    setError('')
    try {
      await onSave({
        positionIds:   applyToAll ? [] : positionIds,
        earningIds,
        deductionIds,
        payPeriodType: derivedPeriodType,
        departmentId:  applyToAll ? null : (selectedDept ? Number(selectedDept) : null),
      })
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save.')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h5 className="font-semibold text-gray-800 text-lg">
            {initial ? 'Edit Payslip Configuration' : 'Add Payslip Configuration'}
          </h5>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-5">
          {error && <div className="bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>}

          {/* Pay Period — read-only, auto-derived from Position's Pay Basis */}
          <div className={`p-3 rounded-lg border-2 ${mixedBasisWarning ? 'border-orange-300 bg-orange-50' : 'border-blue-200 bg-blue-50'}`}>
            <p className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1.5">
              <i className="bi bi-info-circle"></i> Pay Period (auto-detected from Position's Pay Basis)
            </p>
            {mixedBasisWarning ? (
              <p className="text-sm font-semibold text-orange-700">
                ⚠️ Mixed Hourly/Monthly positions selected — configure them separately.
              </p>
            ) : (
              <p className={`text-sm font-semibold ${derivedPeriodType === 'MONTHLY' ? 'text-amber-700' : 'text-blue-700'}`}>
                {derivedPeriodType === 'MONTHLY'
                  ? 'Monthly — semi-monthly cutoffs (1st–15th, 16th–end of month)'
                  : 'Weekly — Wednesday to Tuesday'}
              </p>
            )}
            <p className="text-xs text-gray-400 mt-1">
              Set a position's Pay Basis (Hourly/Monthly) on the Positions page to change this.
            </p>
          </div>

          {/* Apply to all toggle */}
          <label className="flex items-center gap-3 p-3 border border-blue-200 bg-blue-50 rounded-lg cursor-pointer">
            <input type="checkbox" checked={applyToAll}
              onChange={e => { setApplyToAll(e.target.checked); setPositionIds([]); setSelectedDept('') }}
              className="w-4 h-4 accent-blue-600" />
            <div>
              <p className="text-sm font-medium text-blue-700">Apply to all positions (global)</p>
              <p className="text-xs text-blue-500">Department-level and position-specific configs will override this.</p>
            </div>
          </label>

          {!applyToAll && (
            <>
              {/* Department filter / scope */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Department
                </label>
                <select value={selectedDept} onChange={e => handleDeptChange(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                  <option value="">— No department filter —</option>
                  {departments.map(d => (
                    <option key={d.departmentId} value={d.departmentId}>{d.name}</option>
                  ))}
                </select>
                {applyToWholeDept && (
                  <p className="text-xs text-teal-600 mt-1.5 flex items-center gap-1">
                    <i className="bi bi-info-circle"></i>
                    No positions selected below — this will apply to <strong>all positions</strong> in {departments.find(d => d.departmentId === Number(selectedDept))?.name}.
                  </p>
                )}
              </div>

              {/* Position selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Specific Position/s <span className="text-gray-400 font-normal">(optional — leave empty to apply to whole department)</span>
                  {selectedDept && <span className="text-xs text-gray-400 ml-1">
                    ({filteredPositions.length} in selected dept)
                  </span>}
                </label>
                <div className="border border-gray-200 rounded-lg p-3 max-h-44 overflow-y-auto">
                  {filteredPositions.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No positions found.</p>
                  ) : filteredPositions.map(p => (
                    <label key={p.positionId} className="flex items-center gap-2 py-1.5 px-2 cursor-pointer hover:bg-gray-50 rounded">
                      <input type="checkbox"
                        checked={positionIds.includes(p.positionId)}
                        onChange={() => toggle(positionIds, setPositionIds, p.positionId)}
                        className="w-4 h-4 accent-blue-600" />
                      <span className="text-sm">{p.title}</span>
                      <span className="text-xs text-gray-400 ml-auto">{p.department?.name}</span>
                    </label>
                  ))}
                </div>
                {positionIds.length > 0 && (
                  <p className="text-xs text-blue-600 mt-1">{positionIds.length} position(s) selected</p>
                )}
              </div>
            </>
          )}

          {/* Earnings & Deductions */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Earnings</label>
              <div className="border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto min-h-28">
                {earnings.map(e => (
                  <label key={e.id} className="flex items-center gap-2 py-1.5 cursor-pointer hover:bg-gray-50 px-1 rounded">
                    <input type="checkbox"
                      checked={earningIds.includes(e.id)}
                      onChange={() => toggle(earningIds, setEarningIds, e.id)}
                      className="w-4 h-4 accent-green-600" />
                    <span className="text-sm">{e.name}</span>
                    <span className="text-xs text-gray-400 ml-auto">
                      {e.calculationType === 'Percentage' ? `${e.value}%` : e.value != null ? `₱${e.value}` : ''}
                    </span>
                  </label>
                ))}
                {earnings.length === 0 && <p className="text-xs text-gray-400 italic">Add earnings first.</p>}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Deductions</label>
              <div className="border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto min-h-28">
                {deductions.map(d => (
                  <label key={d.id} className="flex items-center gap-2 py-1.5 cursor-pointer hover:bg-gray-50 px-1 rounded">
                    <input type="checkbox"
                      checked={deductionIds.includes(d.id)}
                      onChange={() => toggle(deductionIds, setDeductionIds, d.id)}
                      className="w-4 h-4 accent-red-600" />
                    <span className="text-sm">{d.name}</span>
                    <span className="text-xs text-gray-400 ml-auto">
                      {d.calculationType === 'Percentage' ? `${d.value}%` : d.value != null ? `₱${d.value}` : ''}
                    </span>
                  </label>
                ))}
                {deductions.length === 0 && <p className="text-xs text-gray-400 italic">Add deductions first.</p>}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button type="button" onClick={onClose}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
            <button type="submit"
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">
              {initial ? 'Update' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Holidays Tab ──────────────────────────────────────────────────────────────
function HolidaysTab() {
  const [holidays, setHolidays]       = useState([])
  const [availEarnings, setAvailEarnings] = useState([])
  const [loading, setLoading]         = useState(true)
  const [refresh, setRefresh]         = useState(0)
  const [showAdd, setShowAdd]         = useState(false)
  const [editItem, setEditItem]       = useState(null)
  const [form, setForm]               = useState({ name: '', date: '', type: 'Regular', earningSettingId: '' })
  const [success, setSuccess]         = useState('')
  const [error, setError]             = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const [hRes, eRes] = await Promise.all([getHolidays(), getHolidayEarnings()])
        if (!cancelled) {
          setHolidays(hRes.data)
          setAvailEarnings(eRes.data)
        }
      } catch (err) { console.error(err) }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [refresh])

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  const openAdd  = () => { setForm({ name: '', date: '', type: 'Regular', earningSettingId: '' }); setEditItem(null); setShowAdd(true) }
  const openEdit = h  => { setForm({ name: h.name, date: h.date, type: h.type, earningSettingId: h.earningSettingId ?? '' }); setEditItem(h); setShowAdd(true) }

  const handleSave = async e => {
    e.preventDefault(); setError('')
    try {
      const payload = {
        ...form,
        earningSettingId: form.earningSettingId !== '' ? Number(form.earningSettingId) : null
      }
      if (editItem) await updateHoliday(editItem.id, payload)
      else          await createHoliday(payload)
      setShowAdd(false)
      setSuccess(editItem ? 'Holiday updated.' : 'Holiday added.')
      setRefresh(r => r + 1)
    } catch (err) { setError(err.response?.data?.message || 'Failed to save.') }
  }

  const handleDelete = async id => {
    if (!confirm('Delete this holiday?')) return
    await deleteHoliday(id)
    setSuccess('Holiday deleted.')
    setRefresh(r => r + 1)
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="font-semibold text-gray-700">Holidays</h3>
          <p className="text-xs text-gray-400 mt-0.5">Link a holiday to an earning type — it auto-applies to payslips when an employee works that day.</p>
        </div>
        <button onClick={openAdd}
          className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-plus-circle"></i> Add Holiday
        </button>
      </div>

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          {success} <button onClick={() => setSuccess('')}>✕</button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-blue-600 text-white">
              <tr>
                {['Holiday Name', 'Date', 'Type', 'Linked Earning', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-center font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {holidays.map((h, i) => (
                <tr key={h.id}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-4 py-3 text-center font-medium">{h.name}</td>
                  <td className="px-4 py-3 text-center">{h.date}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-1 rounded text-xs font-semibold
                      ${h.type === 'Regular' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                      {h.type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {h.earningSetting
                      ? <span className="bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full font-medium">
                          <i className="bi bi-link-45deg mr-1"></i>{h.earningSetting.name}
                        </span>
                      : <span className="text-gray-400 text-xs italic">Not linked</span>}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEdit(h)}
                        className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-pencil"></i> Edit
                      </button>
                      <button onClick={() => handleDelete(h.id)}
                        className="bg-red-500 hover:bg-red-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-trash"></i> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {holidays.length === 0 && (
                <tr><td colSpan={5} className="text-center text-gray-400 italic py-10">No holidays added yet.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg">{editItem ? 'Edit Holiday' : 'Add Holiday'}</h5>
              <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <form onSubmit={handleSave} className="px-6 py-5 space-y-4">
              {error && <div className="bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Holiday Name</label>
                <input name="name" value={form.name} onChange={handleChange} required
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                <input name="date" value={form.date} onChange={handleChange} type="date" required
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                <select name="type" value={form.type} onChange={handleChange}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                  <option value="Regular">Regular Holiday</option>
                  <option value="Special">Special Holiday</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Link to Earning <span className="text-gray-400">(optional)</span>
                </label>
                <select name="earningSettingId" value={form.earningSettingId} onChange={handleChange}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                  <option value="">— None —</option>
                  {availEarnings.map(e => (
                    <option key={e.id} value={e.id}>{e.name}
                      {e.calculationType === 'Percentage' ? ` (${e.value}%)` : e.value != null ? ` (₱${e.value})` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-400 mt-1">
                  If linked, this earning auto-applies to payslips when an employee works on this holiday.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button type="button" onClick={() => setShowAdd(false)}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
                <button type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">
                  {editItem ? 'Update' : 'Add Holiday'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}