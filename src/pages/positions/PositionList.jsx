import { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import {
  getPositions,
  createPosition,
  updatePosition,
  deletePosition,
} from '../../services/positionService'
import ImportModal from '../../components/ImportModal'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'
import { getDepartments } from '../../services/departmentService' 

const emptyForm = {
  title: '',
  departmentId: '',
  payBasis: 'HOURLY',
  hourlyRate: '',
  monthlySalary: '',
  monthlyAllowance: '',
}

export default function PositionList() {
  const [positions, setPositions] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  // ── Filters — now multi-select arrays ──────────────────────────────────
  const [filterDeptIds, setFilterDeptIds] = useState([])
  const [filterTitles, setFilterTitles]   = useState([])
  const [filterBases, setFilterBases]     = useState([])

  const [refresh, setRefresh] = useState(0)

  const [showAdd, setShowAdd] = useState(false)
  const [showEdit, setShowEdit] = useState(false)

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const [form, setForm] = useState(emptyForm)
  const [editId, setEditId] = useState(null)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [page, setPage] = useState(1)
  const pageSize = 10
  const [showImport, setShowImport] = useState(false)

useEffect(() => {
  let cancelled = false

  const load = async () => {
    setLoading(true)
    try {
      const [posRes, deptRes] = await Promise.all([
        getPositions(),
        getDepartments(),   // ← fetch departments directly, not derived from positions
      ])
      if (!cancelled) {
        setPositions(posRes.data)
        setDepartments(deptRes.data)   // ← full scoped department list, including empty ones
      }
    } catch (err) {
      console.error(err)
    } finally {
      if (!cancelled) setLoading(false)
    }
  }

  load()
  return () => { cancelled = true }
}, [refresh])

  const filtered = positions.filter(p => {
    const matchSearch = p.title?.toLowerCase().includes(search.toLowerCase())
    const matchDept    = filterDeptIds.length === 0 || filterDeptIds.includes(p.department?.departmentId)
    const matchTitle   = filterTitles.length === 0  || filterTitles.includes(p.title)
    const effectiveBasis = p.payBasis || 'HOURLY'
    const matchBasis   = filterBases.length === 0   || filterBases.includes(effectiveBasis)
    return matchSearch && matchDept && matchTitle && matchBasis
  })

  const paginated  = filtered.slice((page - 1) * pageSize, page * pageSize)
  const totalPages = Math.ceil(filtered.length / pageSize) || 1

  const handleChange = e => {
    const { name, value } = e.target
    if (name === 'payBasis') {
      setForm(f => ({ ...f, payBasis: value, hourlyRate: '', monthlySalary: '', monthlyAllowance: '' }))
    } else {
      setForm(f => ({ ...f, [name]: value }))
    }
  }

  const buildPayload = f => ({
    title:            f.title,
    departmentId:     Number(f.departmentId),
    payBasis:         f.payBasis,
    hourlyRate:       f.payBasis === 'HOURLY'  && f.hourlyRate       !== '' ? Number(f.hourlyRate)       : null,
    monthlySalary:    f.payBasis === 'MONTHLY' && f.monthlySalary    !== '' ? Number(f.monthlySalary)    : null,
    monthlyAllowance: f.payBasis === 'MONTHLY' && f.monthlyAllowance !== '' ? Number(f.monthlyAllowance) : null,
  })

  const handleAdd = async e => {
    e.preventDefault()
    setError('')
    try {
      await createPosition(buildPayload(form))
      setShowAdd(false)
      setForm(emptyForm)
      setSuccess('Position added successfully.')
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add position.')
    }
  }

  const openEdit = pos => {
    setEditId(pos.positionId)
    setForm({
      title:            pos.title || '',
      departmentId:     pos.department?.departmentId || '',
      payBasis:         pos.payBasis || 'HOURLY',
      hourlyRate:       pos.hourlyRate ?? '',
      monthlySalary:    pos.monthlySalary ?? '',
      monthlyAllowance: pos.monthlyAllowance ?? '',
    })
    setShowEdit(true)
    setError('')
  }

  const handleEdit = async e => {
    e.preventDefault()
    setError('')
    try {
      await updatePosition(editId, buildPayload(form))
      setShowEdit(false)
      setSuccess('Position updated successfully.')
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update position.')
    }
  }

  const openDelete = pos => {
    setDeleteTarget(pos)
    setShowDeleteConfirm(true)
  }

  const handleDelete = async () => {
    try {
      await deletePosition(deleteTarget.positionId)
      setShowDeleteConfirm(false)
      setDeleteTarget(null)
      setSuccess('Position deleted.')
      setRefresh(r => r + 1)
    } catch (err) {
      setShowDeleteConfirm(false)
      setError(err.response?.data?.message || 'Failed to delete position.')
    }
  }

  const handleDeptFilterChange = newDeptIds => {
    setFilterDeptIds(newDeptIds)
    setFilterTitles(prev => prev.filter(title => {
      const pos = positions.find(p => p.title === title)
      return newDeptIds.length === 0 || newDeptIds.includes(pos?.department?.departmentId)
    }))
    setPage(1)
  }

  const availableTitles = [...new Set(
    positions
      .filter(p => filterDeptIds.length === 0 || filterDeptIds.includes(p.department?.departmentId))
      .map(p => p.title)
      .filter(Boolean)
  )].sort().map(t => ({ value: t, label: t }))

  const PAY_BASIS_OPTIONS = [
    { value: 'HOURLY',  label: 'Hourly' },
    { value: 'MONTHLY', label: 'Monthly' },
  ]

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">Positions</h2>

        <div className="flex gap-2">
          <button
            onClick={() => setShowImport(true)}
            className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition"
          >
            <i className="bi bi-upload"></i>
            Batch Upload
          </button>

          <button
            onClick={() => { setShowAdd(true); setForm(emptyForm); setError('') }}
            className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition"
          >
            <i className="bi bi-plus-circle"></i>
            Add Position
          </button>
        </div>
      </div>

      {showImport && (
        <ImportModal
          title="Batch Upload Positions"
          templateUrl="/api/positions/template"
          uploadUrl="/api/positions/import"
          onClose={() => setShowImport(false)}
          onSuccess={() => { setShowImport(false); setRefresh(r => r + 1) }}
        />
      )}

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          {success}
          <button onClick={() => setSuccess('')}>✕</button>
        </div>
      )}

      {error && !showAdd && !showEdit && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg flex justify-between">
          {error}
          <button onClick={() => setError('')}>✕</button>
        </div>
      )}

      <div className="mb-4 flex gap-3 flex-wrap">
        <div className="relative">
          <i className="bi bi-search absolute left-3 top-2.5 text-gray-400 text-sm"></i>
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            placeholder="Search by name"
            className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm w-56 focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        </div>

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
          options={availableTitles}
          selected={filterTitles}
          onChange={ids => { setFilterTitles(ids); setPage(1) }}
          getKey={o => o.value}
          getLabel={o => o.label}
        />

        <MultiSelectDropdown
          label="Pay Basis"
          options={PAY_BASIS_OPTIONS}
          selected={filterBases}
          onChange={ids => { setFilterBases(ids); setPage(1) }}
          getKey={o => o.value}
          getLabel={o => o.label}
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm min-w-max">
            <thead className="bg-blue-600 text-white">
              <tr>
                {['Title', 'Department', 'Pay Basis', 'Rate', 'Actions'].map(h => (
                  <th key={h} className="px-6 py-3 text-center font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {paginated.map((pos, i) => (
                <tr key={pos.positionId}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-6 py-3 text-center font-medium whitespace-nowrap">{pos.title}</td>
                  <td className="px-6 py-3 text-center whitespace-nowrap">{pos.department?.name || '—'}</td>
                  <td className="px-6 py-3 text-center">
                    <PayBasisBadge basis={pos.payBasis} />
                  </td>
                  <td className="px-6 py-3 text-center whitespace-nowrap">
                    {pos.payBasis === 'MONTHLY' ? (
                      <div>
                        <p className="font-medium">₱{Number(pos.monthlySalary ?? 0).toLocaleString()}/mo</p>
                        {pos.monthlyAllowance > 0 && (
                          <p className="text-xs text-gray-400">+ ₱{Number(pos.monthlyAllowance).toLocaleString()} allowance</p>
                        )}
                      </div>
                    ) : (
                      <p className="font-medium">₱{Number(pos.hourlyRate ?? 0).toFixed(2)}/hr</p>
                    )}
                  </td>
                  <td className="px-6 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button
                        onClick={() => openEdit(pos)}
                        className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition whitespace-nowrap"
                      >
                        <i className="bi bi-pencil-square"></i> Update
                      </button>

                      <button
                        onClick={() => openDelete(pos)}
                        className="bg-gray-500 hover:bg-gray-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition whitespace-nowrap"
                      >
                        <i className="bi bi-trash"></i> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {paginated.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-gray-400 italic py-10">
                    No positions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-6">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
            className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">
            Previous
          </button>
          {[...Array(totalPages)].map((_, i) => (
            <button key={i} onClick={() => setPage(i + 1)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${page === i + 1 ? 'bg-blue-600 text-white' : 'border hover:bg-gray-50'}`}>
              {i + 1}
            </button>
          ))}
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
            className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">
            Next
          </button>
        </div>
      )}

      {showAdd && (
        <PositionModal
          title="Add Position"
          onClose={() => setShowAdd(false)}
          onSubmit={handleAdd}
          form={form}
          onChange={handleChange}
          departments={departments}
          error={error}
          submitLabel="Add Position"
        />
      )}

      {showEdit && (
        <PositionModal
          title="Update Position"
          onClose={() => setShowEdit(false)}
          onSubmit={handleEdit}
          form={form}
          onChange={handleChange}
          departments={departments}
          error={error}
          submitLabel="Update"
        />
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <i className="bi bi-exclamation-triangle text-red-500 text-lg"></i>
              </div>
              <h5 className="font-semibold text-gray-800 text-lg">Delete Position</h5>
            </div>
            <p className="text-gray-600 text-sm mb-6">
              Are you sure you want to delete <strong>{deleteTarget?.title}</strong>?
              If this position has active employees, deletion will be blocked.
            </p>
            <div className="flex justify-end gap-3">
              <button onClick={() => { setShowDeleteConfirm(false); setDeleteTarget(null) }}
                className="px-4 py-2 rounded-lg border text-sm text-gray-600 hover:bg-gray-50">
                Cancel
              </button>
              <button onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm font-medium">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}

function PayBasisBadge({ basis }) {
  if (basis === 'MONTHLY')
    return (
      <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-700 text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap">
        <i className="bi bi-calendar-month"></i> Monthly
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap">
      <i className="bi bi-clock"></i> Hourly
    </span>
  )
}

function PositionModal({
  title,
  onClose,
  onSubmit,
  form,
  onChange,
  departments,
  error,
  submitLabel,
}) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h5 className="font-semibold text-gray-800 text-lg">{title}</h5>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        <form onSubmit={onSubmit} className="px-6 py-5">
          {error && (
            <div className="mb-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">
              {error}
            </div>
          )}

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Job Title</label>
            <input
              name="title"
              value={form.title}
              onChange={onChange}
              required
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
            <select
              name="departmentId"
              value={form.departmentId}
              onChange={onChange}
              required
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
            >
              <option value="">Select Department</option>
              {departments.map(d => (
                <option key={d.departmentId} value={d.departmentId}>{d.name}</option>
              ))}
            </select>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Pay Basis</label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button"
                onClick={() => onChange({ target: { name: 'payBasis', value: 'HOURLY' } })}
                className={`text-left p-3 rounded-lg border-2 transition
                  ${form.payBasis === 'HOURLY' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <p className={`text-sm font-semibold flex items-center gap-1.5 ${form.payBasis === 'HOURLY' ? 'text-blue-700' : 'text-gray-700'}`}>
                  <i className="bi bi-clock"></i> Hourly
                </p>
                <p className="text-xs text-gray-400 mt-0.5">Paid per hour worked</p>
              </button>
              <button type="button"
                onClick={() => onChange({ target: { name: 'payBasis', value: 'MONTHLY' } })}
                className={`text-left p-3 rounded-lg border-2 transition
                  ${form.payBasis === 'MONTHLY' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <p className={`text-sm font-semibold flex items-center gap-1.5 ${form.payBasis === 'MONTHLY' ? 'text-blue-700' : 'text-gray-700'}`}>
                  <i className="bi bi-calendar-month"></i> Monthly
                </p>
                <p className="text-xs text-gray-400 mt-0.5">Fixed salary, paid in 2 cutoffs</p>
              </button>
            </div>
          </div>

          {form.payBasis === 'HOURLY' ? (
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Hourly Rate (₱)</label>
              <input
                name="hourlyRate"
                value={form.hourlyRate}
                onChange={onChange}
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
              />
            </div>
          ) : (
            <>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Monthly Salary (₱)</label>
                <input
                  name="monthlySalary"
                  value={form.monthlySalary}
                  onChange={onChange}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 35000.00"
                  required
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
                <p className="text-xs text-gray-400 mt-1">
                  <i className="bi bi-info-circle mr-1"></i>
                  Paid in two cutoffs per month (1st–15th, 16th–end): ₱{form.monthlySalary ? (Number(form.monthlySalary) / 2).toFixed(2) : '0.00'} each.
                </p>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Monthly Allowance (₱) <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <input
                  name="monthlyAllowance"
                  value={form.monthlyAllowance}
                  onChange={onChange}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 3000.00"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
                {form.monthlyAllowance && (
                  <p className="text-xs text-gray-400 mt-1">
                    ₱{(Number(form.monthlyAllowance) / 2).toFixed(2)} allowance per cutoff.
                  </p>
                )}
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50"
            >
              Close
            </button>

            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}