import { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import { getEmployees, updateEmployee } from '../../services/employeeService'
import { getDepartments } from '../../services/departmentService'
import { getPositionsByDept } from '../../services/positionService'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'
import axios from 'axios'

const ROLES = ['EMPLOYEE', 'CLERK', 'SITE_ADMIN', 'SUPER_ADMIN']
const ROLE_OPTIONS = ROLES.map(r => ({ value: r, label: r }))

export default function UserManagement() {
  const [users, setUsers]               = useState([])
  const [archived, setArchived]         = useState([])
  const [departments, setDepartments]   = useState([])
  const [allPositions, setAllPositions] = useState([])
  const [positions, setPositions]       = useState([])
  const [loading, setLoading]           = useState(true)
  const [refresh, setRefresh]           = useState(0)
  const [showArchived, setShowArchived] = useState(false)

  // filters — multi-select arrays
  const [searchName, setSearchName]     = useState('')
  const [filterDeptIds, setFilterDeptIds]   = useState([])
  const [filterPositions, setFilterPositions] = useState([])
  const [filterRoles, setFilterRoles]   = useState([])

  const [page, setPage] = useState(1)
  const pageSize        = 10

  const [editTarget, setEditTarget]     = useState(null)
  const [showEdit, setShowEdit]         = useState(false)
  const [showReset, setShowReset]       = useState(false)
  const [showAssign, setShowAssign]     = useState(false)
  const [assignTarget, setAssignTarget] = useState(null)
  const [assignDeptIds, setAssignDeptIds]     = useState([])
  const [allDepartments, setAllDepartments]   = useState([])
  const [managedDeptMap, setManagedDeptMap]   = useState({})
  const [resetTarget, setResetTarget]   = useState(null)
  const [newPassword, setNewPassword]   = useState('')
  const [resetSuccess, setResetSuccess] = useState('')
  const [resetError,  setResetError]    = useState('')
  const [editForm, setEditForm]         = useState({})
  const [editError, setEditError]       = useState('')
  const [success, setSuccess]           = useState('')

  useEffect(() => {
    getDepartments().then(r => setAllDepartments(r.data)).catch(console.error)
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const empRes = await getEmployees()
        if (!cancelled) {
          const all = empRes.data
          setUsers(all.filter(e => e.isActive !== false))
          setArchived(all.filter(e => e.isActive === false))

          const deptMap = new Map()
          const posMap  = new Map()
          all.forEach(e => {
            const d = e.position?.department
            const p = e.position
            if (d) deptMap.set(d.departmentId, d)
            if (p) posMap.set(p.positionId, p)
          })
          setDepartments([...deptMap.values()])
          setAllPositions([...posMap.values()])

          const adminUsers = all.filter(u =>
            u.systemRole === 'CLERK' || u.systemRole === 'SITE_ADMIN')

          const token = localStorage.getItem('token')
          const deptMapResult = {}

          await Promise.all(adminUsers.map(async u => {
            try {
              const res = await axios.get(
                `/api/employees/${u.employeeId}/managed-departments`,
                { headers: { Authorization: `Bearer ${token}` } }
              )
              deptMapResult[u.employeeId] = Array.isArray(res.data) ? res.data : []
            } catch {
              deptMapResult[u.employeeId] = []
            }
          }))

          setManagedDeptMap(deptMapResult)
        }
      } catch (err) { console.error(err) }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [refresh])

  const displayList = showArchived ? archived : users

  const filtered = displayList.filter(u => {
    const matchName = !searchName || `${u.firstName} ${u.lastName}`.toLowerCase().includes(searchName.toLowerCase())
    const matchDept = filterDeptIds.length === 0     || filterDeptIds.includes(u.position?.department?.departmentId)
    const matchPos  = filterPositions.length === 0   || filterPositions.includes(u.position?.title)
    const matchRole = filterRoles.length === 0       || filterRoles.includes(u.systemRole)
    return matchName && matchDept && matchPos && matchRole
  })

  const paginated  = filtered.slice((page - 1) * pageSize, page * pageSize)
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))

  const handleDeptFilterChange = newDeptIds => {
    setFilterDeptIds(newDeptIds)
    setFilterPositions(prev => prev.filter(title => {
      const p = allPositions.find(p => p.title === title)
      return newDeptIds.length === 0 || newDeptIds.includes(p?.department?.departmentId)
    }))
    setPage(1)
  }

  const availablePositionOptions = [...new Set(
    allPositions
      .filter(p => filterDeptIds.length === 0 || filterDeptIds.includes(p.department?.departmentId))
      .map(p => p.title)
      .filter(Boolean)
  )].sort().map(t => ({ value: t, label: t }))

  const openEdit = async u => {
    const deptId = u.position?.department?.departmentId ?? ''
    setEditForm({
      firstName:  u.firstName,
      lastName:   u.lastName,
      username:   u.username,
      email:      u.email    ?? '',
      address:    u.address  ?? '',
      phone:      u.phone    ?? '',
      systemRole: u.systemRole,
      positionId: u.positionId ?? '',
      departmentId: deptId,
      hireDate:   u.hireDate,
    })
    setEditTarget(u)
    setEditError('')
    if (deptId) {
      try { const r = await getPositionsByDept(deptId); setPositions(r.data) }
      catch { setPositions([]) }
    } else setPositions([])
    setShowEdit(true)
  }

  const handleEditChange = async e => {
    const { name, value } = e.target
    if (name === 'departmentId') {
      setEditForm(f => ({ ...f, departmentId: value, positionId: '' }))
      if (value) {
        try { const r = await getPositionsByDept(value); setPositions(r.data) }
        catch { setPositions([]) }
      } else setPositions([])
    } else {
      setEditForm(f => ({ ...f, [name]: value }))
    }
  }

  const handleEditSubmit = async e => {
    e.preventDefault(); setEditError('')
    try {
      await updateEmployee(editTarget.employeeId, {
        ...editForm,
        positionId:   editForm.positionId   || null,
        departmentId: editForm.departmentId || null,
      })
      setShowEdit(false)
      setSuccess('User updated successfully.')
      setRefresh(r => r + 1)
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update.')
    }
  }

  const handleArchive = async u => {
    if (!confirm(`Archive ${u.firstName} ${u.lastName}?`)) return
    try {
      const token = localStorage.getItem('token')
      await axios.put(
        `/api/employees/${u.employeeId}`,
        {
          firstName:  u.firstName,  lastName:   u.lastName,
          username:   u.username,   systemRole: u.systemRole,
          email:      u.email,      phone:      u.phone,
          address:    u.address,    hireDate:   u.hireDate,
          positionId: u.positionId || null,
          isActive:   false,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setSuccess(`${u.firstName} ${u.lastName} archived.`)
      setRefresh(r => r + 1)
    } catch (err) { alert(err.response?.data?.message || 'Failed.') }
  }

  const handleRestore = async u => {
    try {
      const token = localStorage.getItem('token')
      await axios.put(
        `/api/employees/${u.employeeId}`,
        {
          firstName:  u.firstName,  lastName:   u.lastName,
          username:   u.username,   systemRole: u.systemRole,
          email:      u.email,      phone:      u.phone,
          address:    u.address,    hireDate:   u.hireDate,
          positionId: u.positionId || null,
          isActive:   true,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setSuccess(`${u.firstName} ${u.lastName} restored.`)
      setRefresh(r => r + 1)
    } catch (err) { alert(err.response?.data?.message || 'Failed.') }
  }

  const openReset = u => {
    setResetTarget(u); setNewPassword(''); setResetSuccess(''); setResetError(''); setShowReset(true)
  }

  const handleReset = async e => {
    e.preventDefault(); setResetError(''); setResetSuccess('')
    if (newPassword.length < 6) { setResetError('Password must be at least 6 characters.'); return }
    try {
      const token = localStorage.getItem('token')
      await axios.post(
        `/api/employees/${resetTarget.employeeId}/change-password`,
        { newPassword },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setResetSuccess('Password reset successfully.')
      setNewPassword('')
    } catch (err) { setResetError(err.response?.data?.message || 'Failed.') }
  }

  const openAssign = async u => {
    setAssignTarget(u)
    setShowAssign(true)
    try {
      const token  = localStorage.getItem('token')
      const res    = await axios.get(
        `/api/employees/${u.employeeId}/managed-departments`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setAssignDeptIds(Array.isArray(res.data) ? res.data : [])
    } catch {
      setAssignDeptIds(u.managedDepartmentId ? [u.managedDepartmentId] : [])
    }
  }

  const toggleAssignDept = deptId => {
    setAssignDeptIds(prev =>
      prev.includes(deptId) ? prev.filter(d => d !== deptId) : [...prev, deptId]
    )
  }

  const handleAssign = async e => {
    e.preventDefault()
    try {
      const token = localStorage.getItem('token')
      await axios.put(
        `/api/employees/${assignTarget.employeeId}/assign-departments`,
        { departmentIds: assignDeptIds },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setShowAssign(false)
      setSuccess(`Departments assigned to ${assignTarget.firstName} ${assignTarget.lastName}.`)
      setRefresh(r => r + 1)
    } catch (err) { alert(err.response?.data?.message || 'Failed to assign.') }
  }

  const roleBadge = role => ({
    SUPER_ADMIN: 'bg-purple-100 text-purple-700',
    CLERK:       'bg-blue-100 text-blue-700',
    SITE_ADMIN:  'bg-green-100 text-green-700',
    EMPLOYEE:    'bg-gray-100 text-gray-600',
  }[role] ?? 'bg-gray-100 text-gray-500')

  const isAdminRole = r => r === 'CLERK' || r === 'SITE_ADMIN'

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">User Management</h2>
        <button
          onClick={() => { setShowArchived(v => !v); setPage(1) }}
          className={`text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition border
            ${showArchived ? 'bg-gray-600 text-white border-gray-600' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
          <i className={`bi ${showArchived ? 'bi-eye' : 'bi-archive'}`}></i>
          {showArchived ? 'View Active' : 'View Archived'}
        </button>
      </div>

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          {success} <button onClick={() => setSuccess('')}>✕</button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <input value={searchName} onChange={e => { setSearchName(e.target.value); setPage(1) }}
          placeholder="Search Full Name"
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-52 focus:outline-none focus:ring-2 focus:ring-blue-300" />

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
          options={availablePositionOptions}
          selected={filterPositions}
          onChange={ids => { setFilterPositions(ids); setPage(1) }}
          getKey={o => o.value}
          getLabel={o => o.label}
        />

        <MultiSelectDropdown
          label="Role"
          options={ROLE_OPTIONS}
          selected={filterRoles}
          onChange={ids => { setFilterRoles(ids); setPage(1) }}
          getKey={o => o.value}
          getLabel={o => o.label}
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm min-w-max">
            <thead className="bg-blue-600 text-white">
              <tr>
                <th className="px-6 py-3 text-center font-semibold w-56">Full Name</th>
                <th className="px-6 py-3 text-center font-semibold w-36">Position</th>
                <th className="px-6 py-3 text-center font-semibold w-36">Department</th>
                <th className="px-6 py-3 text-center font-semibold w-28">Role</th>
                <th className="px-6 py-3 text-center font-semibold w-40">Managed Dept/s</th>
                <th className="px-6 py-3 text-center font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((u, i) => (
                <tr key={u.employeeId}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-6 py-3 text-center font-medium whitespace-nowrap">{u.firstName} {u.lastName}</td>
                  <td className="px-6 py-3 text-center whitespace-nowrap">{u.position?.title ?? '—'}</td>
                  <td className="px-6 py-3 text-center whitespace-nowrap">{u.position?.department?.name ?? '—'}</td>
                  <td className="px-6 py-3 text-center">
                    <span className={`px-2 py-1 rounded text-xs font-semibold whitespace-nowrap ${roleBadge(u.systemRole)}`}>
                      {u.systemRole}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-center">
                    {isAdminRole(u.systemRole) ? (
                      <div className="flex flex-wrap gap-1 justify-center">
                        {(() => {
                          const deptIds = managedDeptMap[u.employeeId]
                          if (!deptIds || deptIds.length === 0) {
                            return <span className="text-gray-400 text-xs italic">Not assigned</span>
                          }
                          const names = deptIds.map(id => {
                            const d = allDepartments.find(d => d.departmentId === id)
                            return d?.name ?? `Dept ${id}`
                          })
                          return names.map(name => (
                            <span key={name}
                              className="bg-teal-100 text-teal-700 text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap">
                              {name}
                            </span>
                          ))
                        })()}
                      </div>
                    ) : <span className="text-gray-300 text-xs">—</span>}
                  </td>
                  <td className="px-6 py-3 text-center">
                    <div className="flex justify-center items-center gap-2 flex-nowrap">
                      {!showArchived ? (
                        <>
                          <button onClick={() => openEdit(u)}
                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1 whitespace-nowrap">
                            <i className="bi bi-pencil-square"></i> Edit
                          </button>
                          {isAdminRole(u.systemRole) && (
                            <button onClick={() => openAssign(u)}
                              className="bg-teal-600 hover:bg-teal-700 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1 whitespace-nowrap">
                              <i className="bi bi-building"></i> Assign Dept
                            </button>
                          )}
                          <button onClick={() => handleArchive(u)}
                            className="bg-gray-500 hover:bg-gray-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1 whitespace-nowrap">
                            <i className="bi bi-archive"></i> Archive
                          </button>
                          <button onClick={() => openReset(u)}
                            className="bg-orange-500 hover:bg-orange-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1 whitespace-nowrap">
                            <i className="bi bi-key"></i> Reset Password
                          </button>
                        </>
                      ) : (
                        <button onClick={() => handleRestore(u)}
                          className="bg-green-600 hover:bg-green-700 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1 whitespace-nowrap">
                          <i className="bi bi-arrow-counterclockwise"></i> Restore
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr><td colSpan={6} className="text-center text-gray-400 italic py-10">
                  {showArchived ? 'No archived users.' : 'No users found.'}
                </td></tr>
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

      {showEdit && editTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg">Edit User</h5>
              <button onClick={() => setShowEdit(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <form onSubmit={handleEditSubmit} className="px-6 py-5">
              {editError && <div className="mb-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{editError}</div>}
              <div className="grid grid-cols-2 gap-4">
                <EditField label="First Name" name="firstName" value={editForm.firstName} onChange={handleEditChange} required />
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                  <select name="systemRole" value={editForm.systemRole} onChange={handleEditChange}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                    {ROLES.map(r => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}
                  </select>
                </div>
                <EditField label="Last Name" name="lastName" value={editForm.lastName} onChange={handleEditChange} required />
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                  <select name="departmentId" value={editForm.departmentId} onChange={handleEditChange}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                    <option value="">— Select —</option>
                    {departments.map(d => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
                  </select>
                </div>
                <EditField label="Email" name="email" value={editForm.email} onChange={handleEditChange} type="email" />
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Position</label>
                  <select name="positionId" value={editForm.positionId} onChange={handleEditChange}
                    disabled={!editForm.departmentId}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-gray-50">
                    <option value="">— Select —</option>
                    {positions.map(p => <option key={p.positionId} value={p.positionId}>{p.title}</option>)}
                  </select>
                </div>
                <EditField label="Phone" name="phone" value={editForm.phone} onChange={handleEditChange} />
                <EditField label="Hire Date" name="hireDate" value={editForm.hireDate} onChange={handleEditChange} type="date" />
                <div className="col-span-2">
                  <EditField label="Address" name="address" value={editForm.address} onChange={handleEditChange} />
                </div>
              </div>
              <p className="text-xs text-gray-400 mt-3 flex items-center gap-1">
                <i className="bi bi-info-circle"></i>
                To change this user's password, use the <strong>Reset Password</strong> button on the list instead.
              </p>
              <div className="flex justify-end gap-3 mt-6 pt-4 border-t">
                <button type="button" onClick={() => setShowEdit(false)}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
                <button type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Update</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAssign && assignTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg">Assign Departments</h5>
              <button onClick={() => setShowAssign(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <form onSubmit={handleAssign} className="px-6 py-5 space-y-4">
              <p className="text-sm text-gray-600">
                Assigning managed departments to <strong>{assignTarget.firstName} {assignTarget.lastName}</strong>
                {' '}<span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${assignTarget.systemRole === 'CLERK' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                  {assignTarget.systemRole}
                </span>
              </p>
              <p className="text-xs text-gray-400">
                Select one or more departments. This user will only see employees, attendance, and payrolls in these departments.
              </p>
              <div className="border border-gray-200 rounded-lg divide-y max-h-64 overflow-y-auto">
                {allDepartments.map(d => (
                  <label key={d.departmentId}
                    className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50 transition">
                    <input type="checkbox"
                      checked={assignDeptIds.includes(d.departmentId)}
                      onChange={() => toggleAssignDept(d.departmentId)}
                      className="w-4 h-4 accent-teal-600" />
                    <span className="text-sm font-medium text-gray-700">{d.name}</span>
                    {assignDeptIds.includes(d.departmentId) && (
                      <span className="ml-auto text-xs text-teal-600 font-medium">Selected</span>
                    )}
                  </label>
                ))}
              </div>
              {assignDeptIds.length > 0 && (
                <p className="text-xs text-teal-600 font-medium">
                  {assignDeptIds.length} department{assignDeptIds.length > 1 ? 's' : ''} selected
                </p>
              )}
              <div className="flex justify-end gap-3 pt-4 border-t">
                <button type="button" onClick={() => setShowAssign(false)}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
                <button type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium flex items-center gap-2">
                  <i className="bi bi-building"></i> Assign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReset && resetTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center px-6 py-4 border-b">
              <h5 className="font-semibold text-gray-800 text-lg">Reset Password</h5>
              <button onClick={() => setShowReset(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <form onSubmit={handleReset} className="px-6 py-5 space-y-4">
              <p className="text-sm text-gray-600">
                Resetting password for <strong>{resetTarget.firstName} {resetTarget.lastName}</strong>.
              </p>
              {resetSuccess && <div className="bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg">{resetSuccess}</div>}
              {resetError   && <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">{resetError}</div>}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
                <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)}
                  required minLength={6} placeholder="Minimum 6 characters"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t">
                <button type="button" onClick={() => setShowReset(false)}
                  className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
                <button type="submit"
                  className="px-5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium flex items-center gap-2">
                  <i className="bi bi-key"></i> Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  )
}

function EditField({ label, name, value, onChange, type = 'text', required = false }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input type={type} name={name} value={value} onChange={onChange} required={required}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
    </div>
  )
}