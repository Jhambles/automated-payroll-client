import { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import { getPositions } from '../../services/positionService'
import { getEarnings, getDeductions } from '../../services/settingsService'
import { getAllConfigs, saveConfig, deleteConfig } from '../../services/payslipConfigService'

export default function PayslipConfigList() {
  const [configs, setConfigs]         = useState([])
  const [positions, setPositions]     = useState([])
  const [earnings, setEarnings]       = useState([])
  const [deductions, setDeductions]   = useState([])
  const [loading, setLoading]         = useState(true)
  const [refresh, setRefresh]         = useState(0)
  const [showModal, setShowModal]     = useState(false)
  const [form, setForm]               = useState({ positionId: '', earningIds: [], deductionIds: [] })
  const [success, setSuccess]         = useState('')
  const [error, setError]             = useState('')

useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const [cfgRes, posRes, earnRes, dedRes] = await Promise.all([
          getAllConfigs(), getPositions(), getEarnings(), getDeductions()
        ])
        if (!cancelled) {
          setConfigs(cfgRes.data)
          setPositions(posRes.data)
          setEarnings(earnRes.data)
          setDeductions(dedRes.data)
        }
      } catch (err) { console.error(err) }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [refresh])

  const toggleId = (list, id) =>
    list.includes(id) ? list.filter(x => x !== id) : [...list, id]

  const handleSubmit = async e => {
    e.preventDefault()
    setError('')
    if (!form.positionId) { setError('Please select a position.'); return }
    try {
      await saveConfig({
        positionId:   Number(form.positionId),
        earningIds:   form.earningIds,
        deductionIds: form.deductionIds
      })
      setShowModal(false)
      setSuccess('Configuration saved.')
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save.')
    }
  }

  const openEdit = cfg => {
    setForm({
      positionId:   cfg.position?.positionId ?? '',
      earningIds:   cfg.earnings?.map(e => e.id) ?? [],
      deductionIds: cfg.deductions?.map(d => d.id) ?? []
    })
    setShowModal(true)
    setError('')
  }

  const handleDelete = async id => {
    if (!confirm('Delete this configuration?')) return
    await deleteConfig(id)
    setSuccess('Configuration deleted.')
    setRefresh(r => r + 1)
  }

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">Payslip Configuration</h2>
        <button onClick={() => { setForm({ positionId: '', earningIds: [], deductionIds: [] }); setShowModal(true); setError('') }}
          className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-plus-circle"></i> Add Configuration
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
                {['Position', 'Department', 'Earnings', 'Deductions', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-center font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {configs.map((cfg, i) => (
                <tr key={cfg.id}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors
                    ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-4 py-3 text-center font-medium">{cfg.position?.title || '—'}</td>
                  <td className="px-4 py-3 text-center">{cfg.position?.department?.name || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-wrap gap-1 justify-center">
                      {cfg.earnings?.map(e => (
                        <span key={e.id} className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">{e.name}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-wrap gap-1 justify-center">
                      {cfg.deductions?.map(d => (
                        <span key={d.id} className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{d.name}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEdit(cfg)}
                        className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-pencil"></i> Edit
                      </button>
                      <button onClick={() => handleDelete(cfg.id)}
                        className="bg-red-500 hover:bg-red-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-trash"></i> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {configs.length === 0 && (
                <tr><td colSpan={5} className="text-center text-gray-400 italic py-10">No configurations yet.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Config Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg">Payslip Configuration</h5>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="px-6 py-5">
              {error && <div className="mb-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>}

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Position</label>
                <select value={form.positionId}
                  onChange={e => setForm(f => ({ ...f, positionId: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                  <option value="">— Select Position —</option>
                  {positions.map(p => (
                    <option key={p.positionId} value={p.positionId}>{p.title} — {p.department?.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Earnings</p>
                  <div className="border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto">
                    {earnings.map(e => (
                      <label key={e.id} className="flex items-center gap-2 py-1 cursor-pointer hover:bg-gray-50 px-2 rounded">
                        <input type="checkbox"
                          checked={form.earningIds.includes(e.id)}
                          onChange={() => setForm(f => ({ ...f, earningIds: toggleId(f.earningIds, e.id) }))}
                          className="w-4 h-4" />
                        <span className="text-sm">{e.name}</span>
                        <span className="text-xs text-gray-400 ml-auto">
                          {e.calculationType === 'Percentage' ? `${e.value}%` : e.value != null ? `₱${e.value.toFixed(2)}` : ''}
                        </span>
                      </label>
                    ))}
                    {earnings.length === 0 && <p className="text-xs text-gray-400">No earnings configured.</p>}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Deductions</p>
                  <div className="border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto">
                    {deductions.map(d => (
                      <label key={d.id} className="flex items-center gap-2 py-1 cursor-pointer hover:bg-gray-50 px-2 rounded">
                        <input type="checkbox"
                          checked={form.deductionIds.includes(d.id)}
                          onChange={() => setForm(f => ({ ...f, deductionIds: toggleId(f.deductionIds, d.id) }))}
                          className="w-4 h-4" />
                        <span className="text-sm">{d.name}</span>
                        <span className="text-xs text-gray-400 ml-auto">
                          {d.calculationType === 'Percentage' ? `${d.value}%` : d.value != null ? `₱${d.value.toFixed(2)}` : ''}
                        </span>
                      </label>
                    ))}
                    {deductions.length === 0 && <p className="text-xs text-gray-400">No deductions configured.</p>}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-4 border-t">
                <button type="button" onClick={() => setShowModal(false)}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Close</button>
                <button type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  )
}