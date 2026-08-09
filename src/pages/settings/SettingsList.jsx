import { useEffect, useRef, useState } from 'react'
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


const FORMULA_VARIABLES = [
  ['basicPay',      'Basic pay for this period'],
  ['hourlyRate',    'Effective hourly rate (HOURLY-basis)'],
  ['regularHours',  'Total regular hours worked'],
  ['otHours',       'Total overtime hours'],
  ['monthlySalary', 'Monthly salary (MONTHLY-basis)'],
  ['restDayHours',  'Total rest-day hours worked'],
  ['value',         'The Value field above'],
]


const FORMULA_TEMPLATES = [
  { label: '— Custom formula (type your own) —', formula: '' },
  { label: 'SSS contribution (4.5% of Basic Pay)',        formula: 'basicPay * 0.045' },
  { label: 'PhilHealth contribution (2% of Basic Pay)',   formula: 'basicPay * 0.02' },
  { label: 'Pag-IBIG (1% of Basic Pay + ₱200)',           formula: '(basicPay * 0.01) + 200' },
  { label: 'Overtime pay — flat rate (no premium)',       formula: 'otHours * hourlyRate' },
  { label: 'Overtime pay — 125% premium rate',            formula: 'otHours * hourlyRate * 1.25' },
  { label: 'SSS for monthly-basis employees (4.5%)',      formula: 'monthlySalary * 0.045' },
  { label: 'Late deduction (10% of regular hours worked)',formula: 'regularHours * hourlyRate * 0.1' },
]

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
  const [deletingIds, setDeletingIds] = useState([])
  const [selectedConfigIds, setSelectedConfigIds] = useState([])
  const [bulkMismatch, setBulkMismatch] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [selectedDeptConfigIds, setSelectedDeptConfigIds] = useState([])
  const [deptBulkDeleting, setDeptBulkDeleting] = useState(false)
  const [selectedGlobalConfigIds, setSelectedGlobalConfigIds] = useState([])
  const [globalBulkDeleting, setGlobalBulkDeleting] = useState(false)
  const [filterDept,   setFilterDept]   = useState('ALL')
  const [filterPeriod, setFilterPeriod] = useState('ALL')
  const [searchText,   setSearchText]   = useState('')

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
    if (deletingIds.includes(id)) return // already deleting this row (solo or as part of a bulk op) — ignore the repeat click
    if (!confirm('Delete this configuration?')) return
    setDeletingIds(ids => [...ids, id])
    try {
      await deleteConfig(id)
      setSuccess('Configuration deleted.')
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete.')
    } finally {
      setDeletingIds(ids => ids.filter(x => x !== id))
    }
  }

  const openEditConfig = cfg => {
    setEditConfig({

      id:            cfg.id,
      name:          cfg.name ?? '',
      positionIds:   cfg.positions?.map(p => p.positionId) ?? [],
      earningIds:    cfg.earnings?.map(e => e.id) ?? [],
      deductionIds:  cfg.deductions?.map(d => d.id) ?? [],
      departmentId:  cfg.department?.departmentId ?? '',
      payPeriodType: cfg.payPeriodType ?? 'WEEKLY',
    })
    setBulkMismatch(false)
    setShowAddConfig(true)
  }


  const openBulkEdit = () => {
    const selectedCfgs = posConfigs.filter(c => selectedConfigIds.includes(c.id))
    if (selectedCfgs.length === 0) return

    const idsOf = list => (list ?? []).map(x => x.id).sort((a, b) => a - b).join(',')
    const first = selectedCfgs[0]
    const earningsMatch   = selectedCfgs.every(c => idsOf(c.earnings)   === idsOf(first.earnings))
    const deductionsMatch = selectedCfgs.every(c => idsOf(c.deductions) === idsOf(first.deductions))

    const allPositionIds = [...new Set(
      selectedCfgs.flatMap(c => c.positions?.map(p => p.positionId) ?? [])
    )]

    setEditConfig({

      name:          '',
      positionIds:   allPositionIds,
      earningIds:    earningsMatch   ? (first.earnings?.map(e => e.id)   ?? []) : [],
      deductionIds:  deductionsMatch ? (first.deductions?.map(d => d.id) ?? []) : [],
      departmentId:  '',
      payPeriodType: first.payPeriodType ?? 'WEEKLY',
    })
    setBulkMismatch(!earningsMatch || !deductionsMatch)
    setShowAddConfig(true)
  }

  const handleBulkDelete = async () => {
    if (selectedConfigIds.length === 0 || bulkDeleting) return
    if (!confirm(`Delete ${selectedConfigIds.length} configuration(s)? This cannot be undone.`)) return
    setError('')
    setBulkDeleting(true)

    setDeletingIds(ids => [...new Set([...ids, ...selectedConfigIds])])
    try {
      await Promise.all(selectedConfigIds.map(id => deleteConfig(id)))
      setSuccess(`${selectedConfigIds.length} configuration(s) deleted.`)
      setSelectedConfigIds([])
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete one or more configurations.')
    } finally {
      setBulkDeleting(false)
      setDeletingIds(ids => ids.filter(x => !selectedConfigIds.includes(x)))
    }
  }

  const toggleDeptConfigSelected = id =>
    setSelectedDeptConfigIds(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])

  const handleDeptBulkDelete = async () => {
    if (selectedDeptConfigIds.length === 0 || deptBulkDeleting) return
    if (!confirm(`Delete ${selectedDeptConfigIds.length} department-level configuration(s)? This cannot be undone.`)) return
    setError('')
    setDeptBulkDeleting(true)
    setDeletingIds(ids => [...new Set([...ids, ...selectedDeptConfigIds])])
    try {
      await Promise.all(selectedDeptConfigIds.map(id => deleteConfig(id)))
      setSuccess(`${selectedDeptConfigIds.length} configuration(s) deleted.`)
      setSelectedDeptConfigIds([])
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete one or more configurations.')
    } finally {
      setDeptBulkDeleting(false)
      setDeletingIds(ids => ids.filter(x => !selectedDeptConfigIds.includes(x)))
    }
  }

  const toggleGlobalConfigSelected = id =>
    setSelectedGlobalConfigIds(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])

  const handleGlobalBulkDelete = async () => {
    if (selectedGlobalConfigIds.length === 0 || globalBulkDeleting) return
    if (!confirm(`Delete ${selectedGlobalConfigIds.length} global configuration(s)? This cannot be undone.`)) return
    setError('')
    setGlobalBulkDeleting(true)
    setDeletingIds(ids => [...new Set([...ids, ...selectedGlobalConfigIds])])
    try {
      await Promise.all(selectedGlobalConfigIds.map(id => deleteConfig(id)))
      setSuccess(`${selectedGlobalConfigIds.length} configuration(s) deleted.`)
      setSelectedGlobalConfigIds([])
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete one or more configurations.')
    } finally {
      setGlobalBulkDeleting(false)
      setDeletingIds(ids => ids.filter(x => !selectedGlobalConfigIds.includes(x)))
    }
  }


  const globalConfigs = configs.filter(c => (!c.positions || c.positions.length === 0) && !c.department)
  
  const deptConfigs = configs.filter(c => (!c.positions || c.positions.length === 0) && c.department)
 
  const posConfigs = configs.filter(c => c.positions && c.positions.length > 0)

  const periodLabel = type => PAY_PERIOD_OPTIONS.find(p => p.value === type)?.label ?? type ?? 'Weekly'


  const describeConfigPositions = cfg => {
    const cfgPositions = cfg.positions ?? []
    const cfgPositionIds = new Set(cfgPositions.map(p => p.positionId))
    const deptIdsSeen = [...new Set(cfgPositions.map(p => p.department?.departmentId).filter(id => id != null))]

    const groups = []
    const coveredPositionIds = new Set()

    deptIdsSeen.forEach(deptId => {
      const allDeptPositionIds = positions.filter(p => p.department?.departmentId === deptId).map(p => p.positionId)
      const deptName = positions.find(p => p.department?.departmentId === deptId)?.department?.name ?? 'Department'
      const fullyCovered = allDeptPositionIds.length > 1 && allDeptPositionIds.every(id => cfgPositionIds.has(id))
      if (fullyCovered) {
        groups.push({ deptId, name: deptName, count: allDeptPositionIds.length })
        allDeptPositionIds.forEach(id => coveredPositionIds.add(id))
      }
    })

    const individual = cfgPositions.filter(p => !coveredPositionIds.has(p.positionId))
    return { groups, individual }
  }


  const groupPosConfigs = list => {
    const groups = new Map()
    list.forEach(cfg => {
      const key = JSON.stringify({
        name: cfg.name || '',
        payPeriodType: cfg.payPeriodType,
        earnings: (cfg.earnings ?? []).map(e => e.id).sort((a, b) => a - b),
        deductions: (cfg.deductions ?? []).map(d => d.id).sort((a, b) => a - b),
      })
      if (!groups.has(key)) {
        groups.set(key, {
          ids: [],
          name: cfg.name || '',
          payPeriodType: cfg.payPeriodType,
          earnings: cfg.earnings ?? [],
          deductions: cfg.deductions ?? [],
          positionsById: new Map(),
        })
      }
      const g = groups.get(key)
      g.ids.push(cfg.id)
      ;(cfg.positions ?? []).forEach(p => g.positionsById.set(p.positionId, p))
    })
    return [...groups.values()].map(g => ({
      ids: g.ids,
      name: g.name,
      payPeriodType: g.payPeriodType,
      earnings: g.earnings,
      deductions: g.deductions,
      positions: [...g.positionsById.values()],
    }))
  }

  const posConfigGroups = groupPosConfigs(posConfigs)

  const availableDeptNames = [...new Set(
    positions.map(p => p.department?.name).filter(Boolean)
  )].sort()

  const filteredGroups = posConfigGroups.filter(g => {
    if (filterPeriod !== 'ALL' && g.payPeriodType !== filterPeriod) return false
    if (filterDept !== 'ALL' && !g.positions.some(p => p.department?.name === filterDept)) return false
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase()
      const nameMatch = (g.name || '').toLowerCase().includes(q)
      const posMatch = g.positions.some(p => p.title.toLowerCase().includes(q))
      if (!nameMatch && !posMatch) return false
    }
    return true
  })

  const hasActiveFilters = filterDept !== 'ALL' || filterPeriod !== 'ALL' || searchText.trim() !== ''
  const clearFilters = () => { setFilterDept('ALL'); setFilterPeriod('ALL'); setSearchText('') }


  const toggleGroupSelected = ids => {
    setSelectedConfigIds(prev => {
      const allSelected = ids.every(id => prev.includes(id))
      return allSelected ? prev.filter(x => !ids.includes(x)) : [...new Set([...prev, ...ids])]
    })
  }


  const openGroupEdit = group => {
    if (group.ids.length === 1) {
      const cfg = posConfigs.find(c => c.id === group.ids[0])
      if (cfg) openEditConfig(cfg)
      return
    }
    setEditConfig({
      name: group.name || '',
      positionIds: [...new Set(group.positions.map(p => p.positionId))],
      earningIds: group.earnings.map(e => e.id),
      deductionIds: group.deductions.map(d => d.id),
      departmentId: '',
      payPeriodType: group.payPeriodType,
    })
    setBulkMismatch(false)
    setShowAddConfig(true)
  }

  const handleDeleteGroup = async ids => {
    if (ids.length === 0 || ids.some(id => deletingIds.includes(id))) return
    const label = ids.length > 1 ? `${ids.length} configuration(s)` : 'this configuration'
    if (!confirm(`Delete ${label}? This cannot be undone.`)) return
    setError('')
    setDeletingIds(prev => [...new Set([...prev, ...ids])])
    try {
      await Promise.all(ids.map(id => deleteConfig(id)))
      setSuccess(`${label} deleted.`)
      setSelectedConfigIds(prev => prev.filter(x => !ids.includes(x)))
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete.')
    } finally {
      setDeletingIds(prev => prev.filter(x => !ids.includes(x)))
    }
  }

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
        
        <button
          onClick={() => { setEditConfig(null); setShowAddConfig(true) }}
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
                        : e.calculationType === 'Formula'
                        ? 'ƒ(x)'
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
                        : d.calculationType === 'Formula'
                        ? 'ƒ(x)'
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


      {globalConfigs.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden mb-4">
          <div className="px-4 py-3 border-b bg-gray-50 flex justify-between items-center">
            <div>
              <h3 className="font-semibold text-gray-700 flex items-center gap-2">
                <i className="bi bi-globe text-blue-600"></i> Global Configuration
              </h3>
              {globalConfigs.length > 1 && (
                <p className="text-xs text-orange-600 mt-0.5">
                  <i className="bi bi-exclamation-triangle"></i> {globalConfigs.length} global configurations found — this shouldn't normally happen. Review and delete the extras below.
                </p>
              )}
              {globalConfigs.length === 1 && (
                <p className="text-xs text-gray-400 mt-0.5">
                  To change this, use Edit below — "Add Configuration" always creates a new, separate config now.
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
         
              {globalConfigs.length > 1 && (
                <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer">
                  <input type="checkbox"
                    checked={selectedGlobalConfigIds.length === globalConfigs.length}
                    onChange={e => setSelectedGlobalConfigIds(e.target.checked ? globalConfigs.map(c => c.id) : [])}
                    className="w-4 h-4 accent-blue-600" />
                  Select all
                </label>
              )}
              {selectedGlobalConfigIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">{selectedGlobalConfigIds.length} selected</span>
                  <button onClick={handleGlobalBulkDelete} disabled={globalBulkDeleting}
                    className="bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1">
                    <i className="bi bi-trash"></i> {globalBulkDeleting ? 'Deleting…' : 'Bulk Delete Selected'}
                  </button>
                  <button onClick={() => setSelectedGlobalConfigIds([])} disabled={globalBulkDeleting}
                    className="text-gray-400 hover:text-gray-600 disabled:opacity-50 text-xs px-2">Clear</button>
                </div>
              )}
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {globalConfigs.map(cfg => (
              <div key={cfg.id} className="p-4 flex justify-between items-center bg-blue-50/40 hover:bg-blue-50 transition-colors">
                <div className="flex items-start gap-3">
                  {/* Selection checkbox only matters once there's more than
                      one row to disambiguate — shown always for consistency
                      with the other tables. */}
                  <input type="checkbox"
                    checked={selectedGlobalConfigIds.includes(cfg.id)}
                    onChange={() => toggleGlobalConfigSelected(cfg.id)}
                    className="w-4 h-4 accent-blue-600 mt-1" />
                  <div>
                    <p className="text-sm font-semibold text-blue-700 flex items-center gap-2">
                      <i className="bi bi-globe"></i> {cfg.name || 'Global Configuration'}
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PERIOD_BADGE[cfg.payPeriodType] ?? PERIOD_BADGE.WEEKLY}`}>
                        {periodLabel(cfg.payPeriodType)}
                      </span>
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      <i className="bi bi-building"></i> Department: <span className="font-medium">All departments</span>
                      <span className="mx-1.5 text-gray-300">•</span>
                      Applies to all positions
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
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => openEditConfig(cfg)}
                    className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                    <i className="bi bi-pencil"></i> Edit
                  </button>
                  <button onClick={() => handleDeleteConfig(cfg.id)}
                    disabled={deletingIds.includes(cfg.id)}
                    className="bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                    <i className="bi bi-trash"></i> {deletingIds.includes(cfg.id) ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Department-level configs */}
      {deptConfigs.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden mb-4">
          <div className="px-4 py-3 border-b bg-gray-50 flex justify-between items-center">
            <div>
              <h3 className="font-semibold text-gray-700">Department-Level Configurations</h3>
              <p className="text-xs text-gray-400">Legacy — new configs always attach to specific positions now. Use this to clean up old entries.</p>
            </div>
            {selectedDeptConfigIds.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">{selectedDeptConfigIds.length} selected</span>
                <button onClick={handleDeptBulkDelete} disabled={deptBulkDeleting}
                  className="bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1">
                  <i className="bi bi-trash"></i> {deptBulkDeleting ? 'Deleting…' : 'Bulk Delete Selected'}
                </button>
                <button onClick={() => setSelectedDeptConfigIds([])} disabled={deptBulkDeleting}
                  className="text-gray-400 hover:text-gray-600 disabled:opacity-50 text-xs px-2">Clear</button>
              </div>
            )}
          </div>
          {/* Bounded + scrollable — previously this list had no container at
              all and just grew the page indefinitely as duplicate rows piled up. */}
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {deptConfigs.map(cfg => (
              <div key={cfg.id} className="p-4 flex justify-between items-center hover:bg-teal-50/50 transition-colors">
                <div className="flex items-start gap-3">
                  <input type="checkbox"
                    checked={selectedDeptConfigIds.includes(cfg.id)}
                    onChange={() => toggleDeptConfigSelected(cfg.id)}
                    className="w-4 h-4 accent-teal-600 mt-1" />
                  <div>
                    <p className="text-sm font-semibold text-teal-700 flex items-center gap-2">
                      <i className="bi bi-building"></i> {cfg.name || `${cfg.department?.name} (all positions in dept)`}
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PERIOD_BADGE[cfg.payPeriodType] ?? PERIOD_BADGE.WEEKLY}`}>
                        {periodLabel(cfg.payPeriodType)}
                      </span>
                    </p>
                    {cfg.name && (
                      <p className="text-xs text-gray-500 mt-0.5">
                        <i className="bi bi-building"></i> Department: <span className="font-medium">{cfg.department?.name}</span>
                        <span className="mx-1.5 text-gray-300">•</span>
                        All positions in dept
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1 mt-2">
                      {cfg.earnings?.map(e => (
                        <span key={e.id} className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">{e.name}</span>
                      ))}
                      {cfg.deductions?.map(d => (
                        <span key={d.id} className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{d.name}</span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => openEditConfig(cfg)}
                    className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                    <i className="bi bi-pencil"></i> Edit
                  </button>
                  <button onClick={() => handleDeleteConfig(cfg.id)}
                    disabled={deletingIds.includes(cfg.id)}
                    className="bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                    <i className="bi bi-trash"></i> {deletingIds.includes(cfg.id) ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Position-specific configs table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b bg-gray-50 flex justify-between items-center">
          <h3 className="font-semibold text-gray-700">Position-Specific Configurations</h3>
          {selectedConfigIds.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">{selectedConfigIds.length} selected</span>
              <button onClick={openBulkEdit} disabled={bulkDeleting}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1">
                <i className="bi bi-pencil-square"></i> Bulk Edit Selected
              </button>
              <button onClick={handleBulkDelete} disabled={bulkDeleting}
                className="bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1">
                <i className="bi bi-trash"></i> {bulkDeleting ? 'Deleting…' : 'Bulk Delete Selected'}
              </button>
              <button onClick={() => setSelectedConfigIds([])} disabled={bulkDeleting}
                className="text-gray-400 hover:text-gray-600 disabled:opacity-50 text-xs px-2">Clear</button>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-b bg-gray-50/60 flex flex-wrap items-center gap-2">
          <select value={filterDept} onChange={e => setFilterDept(e.target.value)}
            className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300">
            <option value="ALL">All Departments</option>
            {availableDeptNames.map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <select value={filterPeriod} onChange={e => setFilterPeriod(e.target.value)}
            className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300">
            <option value="ALL">All Pay Periods</option>
            {PAY_PERIOD_OPTIONS.map(p => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
          <input value={searchText} onChange={e => setSearchText(e.target.value)}
            placeholder="Search name or position..."
            className="text-xs border border-gray-200 rounded-lg px-3 py-1.5 flex-1 min-w-[180px] focus:outline-none focus:ring-2 focus:ring-blue-300" />
          {hasActiveFilters && (
            <button onClick={clearFilters}
              className="text-xs text-gray-400 hover:text-gray-600 px-2">Clear filters</button>
          )}
          {hasActiveFilters && (
            <span className="text-xs text-gray-400">{filteredGroups.length} of {posConfigGroups.length} shown</span>
          )}
        </div>

        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="px-3 py-3 text-center">
                  <input type="checkbox"
                    checked={(() => {
                      const visibleIds = filteredGroups.flatMap(g => g.ids)
                      return visibleIds.length > 0 && visibleIds.every(id => selectedConfigIds.includes(id))
                    })()}
                    onChange={e => {
                      const visibleIds = filteredGroups.flatMap(g => g.ids)
                      setSelectedConfigIds(prev => e.target.checked
                        ? [...new Set([...prev, ...visibleIds])]
                        : prev.filter(id => !visibleIds.includes(id)))
                    }}
                    className="w-4 h-4 accent-blue-600" />
                </th>
                {['Name', 'Position(s)', 'Department', 'Pay Period', 'Earnings', 'Deductions', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-center font-semibold text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredGroups.map((group, i) => {
                const deptNames = [...new Set(group.positions.map(p => p.department?.name).filter(Boolean))]
                const { groups, individual } = describeConfigPositions({ positions: group.positions })
                const rowKey = group.ids.join('-')
                const rowSelected = group.ids.every(id => selectedConfigIds.includes(id))
                const rowDeleting = group.ids.some(id => deletingIds.includes(id))
                return (
                <tr key={rowKey}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'} ${rowSelected ? '!bg-blue-50' : ''}`}>
                  <td className="px-3 py-3 text-center">
                    <input type="checkbox"
                      checked={rowSelected}
                      onChange={() => toggleGroupSelected(group.ids)}
                      className="w-4 h-4 accent-blue-600" />
                  </td>
                  <td className="px-4 py-3 text-center text-gray-600">
                    {group.name || <span className="text-gray-300 italic">—</span>}
                  </td>
                  <td className="px-4 py-3 text-center font-medium">
                    <div className="flex flex-wrap gap-1 justify-center">
                      {/* Full-department groups collapse into one badge each
                          instead of listing every position individually. */}
                      {groups.map(g => (
                        <span key={g.deptId} className="bg-teal-100 text-teal-700 text-xs px-2 py-0.5 rounded-full font-medium">
                          <i className="bi bi-building mr-1"></i>{g.name} ({g.count})
                        </span>
                      ))}
                      {individual.map(p => (
                        <span key={p.positionId} className="bg-slate-100 text-slate-700 text-xs px-2 py-0.5 rounded-full">{p.title}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center text-gray-500">
                    {deptNames.length === 0 ? '—'
                      : deptNames.length === 1 ? deptNames[0]
                      : `${deptNames.length} departments`}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PERIOD_BADGE[group.payPeriodType] ?? PERIOD_BADGE.WEEKLY}`}>
                      {periodLabel(group.payPeriodType)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-wrap gap-1 justify-center">
                      {group.earnings.length > 0
                        ? group.earnings.map(e => (
                            <span key={e.id} className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">{e.name}</span>
                          ))
                        : <span className="text-gray-400 text-xs italic">None</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-wrap gap-1 justify-center">
                      {group.deductions.length > 0
                        ? group.deductions.map(d => (
                            <span key={d.id} className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{d.name}</span>
                          ))
                        : <span className="text-gray-400 text-xs italic">None</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openGroupEdit(group)}
                        className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-pencil"></i> Edit
                      </button>
                      <button onClick={() => handleDeleteGroup(group.ids)}
                        disabled={rowDeleting}
                        className="bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-trash"></i> {rowDeleting ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              )})}
              {filteredGroups.length === 0 && (
                <tr><td colSpan={8} className="text-center text-gray-400 italic py-10">
                  {posConfigGroups.length === 0
                    ? 'No position-specific configurations yet.'
                    : 'No configurations match your filters.'}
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
          bulkMismatch={bulkMismatch}
          onClose={() => { setShowAddConfig(false); setEditConfig(null); setBulkMismatch(false) }}
          onSave={async form => {
            await saveConfig(form)
            setShowAddConfig(false); setEditConfig(null); setBulkMismatch(false)
            setSelectedConfigIds([])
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
  const [template, setTemplate] = useState('')
  const formulaRef = useRef(null)

  const handleChange = e => {
    const { name, value, type: t, checked } = e.target
    setForm(f => ({ ...f, [name]: t === 'checkbox' ? checked : value }))
  }

  // Inserts a variable token at the current cursor position in the Formula
  // textarea, so admins never have to remember/spell variable names by hand.
  const insertVariable = varName => {
    const el = formulaRef.current
    const current = form.formula || ''
    if (!el) {
      setForm(f => ({ ...f, formula: current + varName }))
      return
    }
    const start = el.selectionStart ?? current.length
    const end = el.selectionEnd ?? current.length
    const next = current.slice(0, start) + varName + current.slice(end)
    setForm(f => ({ ...f, formula: next }))
    // Restore focus + cursor position after the value updates and re-renders
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + varName.length
      el.setSelectionRange(pos, pos)
    })
  }

  const applyTemplate = value => {
    setTemplate(value)
    const tpl = FORMULA_TEMPLATES.find(t => t.formula === value)
    if (tpl) setForm(f => ({ ...f, formula: tpl.formula }))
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
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[92vh] overflow-y-auto">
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
              {form.calculationType === 'Formula' && (
                <span className="text-gray-400 font-normal"> — optional, usable in your formula as <code className="text-blue-600">value</code></span>
              )}
            </label>
            <input name="value" value={form.value} onChange={handleChange} type="number" step="0.01" min="0"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          {form.calculationType === 'Formula' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Formula</label>

              {/* Template picker — fills the formula for you, no typing required */}
              <select value={template} onChange={e => applyTemplate(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-blue-300">
                {FORMULA_TEMPLATES.map(t => (
                  <option key={t.label} value={t.formula}>{t.label}</option>
                ))}
              </select>

              <textarea ref={formulaRef} name="formula" value={form.formula ?? ''} onChange={handleChange} rows={3}
                placeholder="e.g. basicPay * 0.045"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-300" />

              <div className="mt-2 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <p className="text-xs font-semibold text-gray-600 mb-1.5">
                  Click a variable to insert it at your cursor:
                </p>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                  {FORMULA_VARIABLES.map(([v, desc]) => (
                    <button type="button" key={v} onClick={() => insertVariable(v)}
                      title={`Insert "${v}"`}
                      className="flex items-start gap-1 text-left hover:bg-blue-100 rounded px-1 py-0.5 transition">
                      <code className="text-xs text-blue-700 font-mono bg-blue-50 px-1 rounded shrink-0">{v}</code>
                      <span className="text-xs text-gray-400">{desc}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-2 pt-2 border-t border-gray-200">
                  <p className="text-xs font-semibold text-gray-600 mb-1">Examples:</p>
                  <div className="space-y-1">
                    {[
                      ['basicPay * 0.045',               'SSS contribution (4.5%)'],
                      ['basicPay * 0.02',                'PhilHealth contribution (2%)'],
                      ['(basicPay * 0.01) + 200',        'Pag-IBIG (1% + ₱200 cap)'],
                      ['otHours * hourlyRate',            'OT pay (flat rate, no premium)'],
                      ['otHours * hourlyRate * 1.25',    'OT pay (125% premium)'],
                      ['monthlySalary * 0.045',          'SSS for monthly employees'],
                      ['regularHours * hourlyRate * 0.1','Late deduction (10%)'],
                    ].map(([ex, desc]) => (
                      <div key={ex} className="flex items-center gap-2">
                        <button type="button" onClick={() => setForm(f => ({ ...f, formula: ex }))}
                          title="Use this formula">
                          <code className="text-xs text-green-700 font-mono bg-green-50 hover:bg-green-100 px-1.5 py-0.5 rounded transition">{ex}</code>
                        </button>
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
        .replace(/\bbasicPay\b/gi,      String(sample.basicPay))
        .replace(/\bhourlyRate\b/gi,    String(sample.hourlyRate))
        .replace(/\bregularHours\b/gi,  String(sample.regularHours))
        .replace(/\botHours\b/gi,       String(sample.otHours))
        .replace(/\bmonthlySalary\b/gi, String(sample.monthlySalary))
        .replace(/\brestDayHours\b/gi,  String(sample.restDayHours))
        .replace(/\bvalue\b/gi,         String(sample.value))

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
function PayslipConfigModal({ initial, positions, departments, earnings, deductions, bulkMismatch, onClose, onSave }) {

  const [selectedDepts,  setSelectedDepts]  = useState(initial?.departmentId ? [initial.departmentId] : [])
  const [positionIds,    setPositionIds]    = useState(initial?.positionIds  ?? [])
  const [earningIds,     setEarningIds]     = useState(initial?.earningIds   ?? [])
  const [deductionIds,   setDeductionIds]   = useState(initial?.deductionIds ?? [])

  const [name, setName] = useState(initial?.name ?? '')
  const [error, setError] = useState('')

  const [saving, setSaving] = useState(false)

  const filteredPositions = selectedDepts.length > 0
    ? positions.filter(p => selectedDepts.includes(p.department?.departmentId))
    : positions

  const selectedPositionObjs = positions.filter(p => positionIds.includes(p.positionId))
  const basisSet = new Set(selectedPositionObjs.map(p => p.payBasis || 'HOURLY'))

  let derivedPeriodType = 'WEEKLY'
  let mixedBasisWarning = false

  if (selectedPositionObjs.length > 0) {
    if (basisSet.size > 1) mixedBasisWarning = true
    derivedPeriodType = selectedPositionObjs[0]?.payBasis === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY'
  }

  const toggle = (list, setList, id) =>
    setList(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id])


  const isDeptFullySelected = deptId => {
    const deptPositionIds = positions.filter(p => p.department?.departmentId === deptId).map(p => p.positionId)
    return deptPositionIds.length > 0 && deptPositionIds.every(id => positionIds.includes(id))
  }

  
  const handleDeptToggle = deptId => {
    const deptPositionIds = positions.filter(p => p.department?.departmentId === deptId).map(p => p.positionId)
    const fullySelected = isDeptFullySelected(deptId)

    if (fullySelected) {
      setSelectedDepts(ds => ds.filter(x => x !== deptId))
      setPositionIds(ids => ids.filter(id => !deptPositionIds.includes(id)))
    } else {
      setSelectedDepts(ds => ds.includes(deptId) ? ds : [...ds, deptId])
      setPositionIds(ids => [...new Set([...ids, ...deptPositionIds])])
    }
  }

  const handleSubmit = async e => {
    e.preventDefault()
    if (saving) return // already submitting — ignore the repeat click
    if (positionIds.length === 0) {
      setError('Select at least one position — check a department to select everyone in it, or tick individual positions below.')
      return
    }
    if (mixedBasisWarning) {
      setError('Selected positions mix Hourly and Monthly pay basis. Configure them separately — Hourly positions use Weekly periods, Monthly positions use semi-monthly cutoffs.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await onSave({

        id:            initial?.id,
        name:          name || null,
        positionIds,
        earningIds,
        deductionIds,
        payPeriodType: derivedPeriodType,

        departmentId:  null,
      })
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save.')
    } finally {
      setSaving(false)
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

          {bulkMismatch && (
            <div className="bg-orange-50 border border-orange-200 text-orange-700 text-xs px-4 py-3 rounded-lg flex items-start gap-2">
              <i className="bi bi-exclamation-triangle mt-0.5"></i>
              <span>
                The selected rows currently have <strong>different</strong> Earnings/Deductions from each
                other, so nothing is pre-checked below. Saving will make every selected position match
                exactly what you check here — review carefully before saving.
              </span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Configuration Name <span className="text-gray-400 font-normal">(optional — helps identify this config in the tables)</span>
            </label>
            <input value={name} onChange={e => setName(e.target.value)}
              placeholder="e.g. Field Staff Overtime Policy"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>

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

          <div className="flex gap-2">
            <button type="button"
              onClick={() => setPositionIds(filteredPositions.filter(p => (p.payBasis || 'HOURLY') === 'HOURLY').map(p => p.positionId))}
              className="flex-1 text-xs px-3 py-2 rounded-lg font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition">
              <i className="bi bi-lightning-charge"></i> Select all Hourly{selectedDepts.length > 0 ? ' (in checked depts)' : ' positions'}
            </button>
            <button type="button"
              onClick={() => setPositionIds(filteredPositions.filter(p => p.payBasis === 'MONTHLY').map(p => p.positionId))}
              className="flex-1 text-xs px-3 py-2 rounded-lg font-medium bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 transition">
              <i className="bi bi-lightning-charge"></i> Select all Monthly{selectedDepts.length > 0 ? ' (in checked depts)' : ' positions'}
            </button>
          </div>
          {selectedDepts.length > 0 && (
            <p className="text-xs text-gray-400 -mt-3">
              Scoped to the {selectedDepts.length} checked department{selectedDepts.length > 1 ? 's' : ''} above.
              Uncheck all departments to select across your whole company instead.
            </p>
          )}

  
          <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Department <span className="text-gray-400 font-normal">(checking one selects all its positions below)</span>
                </label>
                <div className="border border-gray-200 rounded-lg p-3 max-h-32 overflow-y-auto">
                  {departments.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No departments found.</p>
                  ) : departments.map(d => (
                    <label key={d.departmentId} className="flex items-center gap-2 py-1 px-1 cursor-pointer hover:bg-gray-50 rounded">
                      <input type="checkbox"
                        checked={isDeptFullySelected(d.departmentId)}
                        onChange={() => handleDeptToggle(d.departmentId)}
                        className="w-4 h-4 accent-teal-600" />
                      <span className="text-sm">{d.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Position selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Positions
                  {selectedDepts.length > 0 && <span className="text-xs text-gray-400 ml-1">
                    ({filteredPositions.length} in checked dept{selectedDepts.length > 1 ? 's' : ''})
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
                      {e.calculationType === 'Percentage' ? `${e.value}%` : e.calculationType === 'Formula' ? 'ƒ(x)' : e.value != null ? `₱${e.value}` : ''}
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
                      {d.calculationType === 'Percentage' ? `${d.value}%` : d.calculationType === 'Formula' ? 'ƒ(x)' : d.value != null ? `₱${d.value}` : ''}
                    </span>
                  </label>
                ))}
                {deductions.length === 0 && <p className="text-xs text-gray-400 italic">Add deductions first.</p>}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button type="button" onClick={onClose} disabled={saving}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-medium">
              {saving ? 'Saving…' : (initial ? 'Update' : 'Save Configuration')}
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