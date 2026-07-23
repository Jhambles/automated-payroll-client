import { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import { getDepartments, createDepartment, updateDepartment, deleteDepartment } from '../../services/departmentService'

const emptyForm = { name: '', description: '' }

export default function DepartmentList() {
  const [departments, setDepartments]             = useState([])
  const [loading, setLoading]                     = useState(true)
  const [search, setSearch]                       = useState('')
  const [refresh, setRefresh]                     = useState(0)
  const [showAdd, setShowAdd]                     = useState(false)
  const [showEdit, setShowEdit]                   = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteTarget, setDeleteTarget]           = useState(null)
  const [form, setForm]                           = useState(emptyForm)
  const [editId, setEditId]                       = useState(null)
  const [error, setError]                         = useState('')
  const [success, setSuccess]                     = useState('')
  const [page, setPage]                           = useState(1)
  const pageSize                                  = 10

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const res = await getDepartments()
        if (!cancelled) setDepartments(res.data)
      } catch (err) { console.error(err) }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [refresh])

  const filtered   = departments.filter(d => d.name.toLowerCase().includes(search.toLowerCase()))
  const paginated  = filtered.slice((page - 1) * pageSize, page * pageSize)
  const totalPages = Math.ceil(filtered.length / pageSize)

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  const handleAdd = async e => {
    e.preventDefault(); setError('')
    try {
      await createDepartment(form)
      setShowAdd(false); setForm(emptyForm)
      setSuccess('Department added successfully.')
      setRefresh(r => r + 1)
    } catch (err) { setError(err.response?.data?.message || 'Failed to add department.') }
  }

  const openEdit = dept => {
    setEditId(dept.departmentId)
    setForm({ name: dept.name, description: dept.description || '' })
    setShowEdit(true); setError('')
  }

  const handleEdit = async e => {
    e.preventDefault(); setError('')
    try {
      await updateDepartment(editId, form)
      setShowEdit(false)
      setSuccess('Department updated successfully.')
      setRefresh(r => r + 1)
    } catch (err) { setError(err.response?.data?.message || 'Failed to update department.') }
  }

  const openDelete = async dept => {
    setDeleteTarget(dept)
    try {
      await deleteDepartment(dept.departmentId, false)
      setSuccess('Department deleted successfully.')
      setRefresh(r => r + 1)
    } catch (err) {
      const msg = err.response?.data?.message || ''
      if (msg.includes('positions')) setShowDeleteConfirm(true)
      else setError(msg)
    }
  }

  const handleForceDelete = async () => {
    try {
      await deleteDepartment(deleteTarget.departmentId, true)
      setShowDeleteConfirm(false); setDeleteTarget(null)
      setSuccess('Department and its positions deleted.')
      setRefresh(r => r + 1)
    } catch (err) { setError(err.response?.data?.message || 'Failed to delete.') }
  }

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">Departments</h2>
        <button onClick={() => { setShowAdd(true); setForm(emptyForm); setError('') }}
          className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
          <i className="bi bi-plus-circle"></i> Add Department
        </button>
      </div>

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          {success} <button onClick={() => setSuccess('')}>✕</button>
        </div>
      )}

      <div className="mb-4">
        <div className="relative">
          <i className="bi bi-search absolute left-3 top-2.5 text-gray-400 text-sm"></i>
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
            placeholder="Search departments by name..."
            className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm w-80 focus:outline-none focus:ring-2 focus:ring-blue-300" />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-blue-600 text-white">
              <tr>
                <th className="px-6 py-3 text-center font-semibold">Department Name</th>
                <th className="px-6 py-3 text-center font-semibold">Description</th>
                <th className="px-6 py-3 text-center font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((dept, i) => (
                <tr key={dept.departmentId}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-6 py-3 text-center font-medium">{dept.name}</td>
                  <td className="px-6 py-3 text-center text-gray-500">{dept.description || '—'}</td>
                  <td className="px-6 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEdit(dept)}
                        className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-pencil"></i> Edit
                      </button>
                      <button onClick={() => openDelete(dept)}
                        className="bg-gray-500 hover:bg-gray-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition">
                        <i className="bi bi-trash"></i> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr><td colSpan={4} className="text-center text-gray-400 italic py-10">No departments found.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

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

      {showAdd && <Modal title="Add Department" onClose={() => setShowAdd(false)}
        onSubmit={handleAdd} form={form} onChange={handleChange} error={error} submitLabel="Add Department" />}
      {showEdit && <Modal title="Edit Department" onClose={() => setShowEdit(false)}
        onSubmit={handleEdit} form={form} onChange={handleChange} error={error} submitLabel="Update" />}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <i className="bi bi-exclamation-triangle text-red-500 text-lg"></i>
              </div>
              <h5 className="font-semibold text-gray-800 text-lg">Warning</h5>
            </div>
            <p className="text-gray-600 text-sm mb-6">
              <strong>{deleteTarget?.name}</strong> has active positions. Deleting will also delete all its positions. This cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button onClick={() => { setShowDeleteConfirm(false); setDeleteTarget(null) }}
                className="px-4 py-2 rounded-lg border text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={handleForceDelete}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm font-medium">Delete Anyway</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}

function Modal({ title, onClose, onSubmit, form, onChange, error, submitLabel }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h5 className="font-semibold text-gray-800 text-lg">{title}</h5>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>
        <form onSubmit={onSubmit} className="px-6 py-5">
          {error && <div className="mb-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Department Name</label>
            <input name="name" value={form.name} onChange={onChange} required
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input name="description" value={form.description} onChange={onChange}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t">
            <button type="button" onClick={onClose}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
            <button type="submit"
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">{submitLabel}</button>
          </div>
        </form>
      </div>
    </div>
  )
}