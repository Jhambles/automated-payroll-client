import { useEffect, useState } from 'react'
import Layout from '../../components/Layout'
import {
  getEmployees, createEmployee, updateEmployee, deleteEmployee
} from '../../services/employeeService'
import { getPositionsByDept, getPositions } from '../../services/positionService'
import { getUser } from '../../services/authService'
import ImportModal from '../../components/ImportModal'
import MultiSelectDropdown from '../../components/MultiSelectDropdown'
import { getDepartments } from '../../services/departmentService'  

const PAGE_SIZE = 15

const emptyForm = {
  firstName: '', lastName: '', username: '', password: '',
  email: '', phone: '', address: '', systemRole: 'EMPLOYEE',
  positionId: '', departmentId: '',
  hireDate: new Date().toISOString().split('T')[0],
  salaryType: 'HOURLY',
  salaryRate: '',
  monthlyAllowanceOverride: '',
  paymentMethod: 'CASH',
  accountNumber: '',
}

export default function EmployeeList() {
  const [employees, setEmployees]                 = useState([])
  const [departments, setDepartments]             = useState([])
  const [positions, setPositions]                 = useState([])       // used by Add/Edit modal (scoped by selected dept)
  const [allPositions, setAllPositions]           = useState([])       // used by the filter dropdown — full list, direct fetch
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

  const [filterDeptIds, setFilterDeptIds]         = useState([])
  const [filterPositionIds, setFilterPositionIds] = useState([])

  const [page, setPage]                           = useState(1)
  const currentUser = getUser()
  const canSeeRole  = ['SUPER_ADMIN', 'CLERK'].includes(currentUser?.systemRole)
  const [showImport, setShowImport] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const [empRes, deptRes, posRes] = await Promise.all([
          getEmployees(),
          getDepartments(),
          getPositions(),   // ← fetch directly instead of deriving from employees
        ])
        if (!cancelled) {
          setEmployees(empRes.data)
          setDepartments(deptRes.data)
          setAllPositions(posRes.data)
        }
      } catch (err) {
        console.error('Failed to load', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [refresh])

  const handleDeptChange = async (deptId) => {
    setForm(f => ({ ...f, departmentId: deptId, positionId: '' }))
    if (!deptId) { setPositions([]); return }
    try {
      const res = await getPositionsByDept(deptId)
      setPositions(res.data)
    } catch { setPositions([]) }
  }

  const filtered = employees.filter(e => {
    const matchSearch   = `${e.firstName} ${e.lastName} ${e.username}`.toLowerCase().includes(search.toLowerCase())
    const matchDept     = filterDeptIds.length === 0     || filterDeptIds.includes(e.position?.department?.departmentId)
    const matchPosition = filterPositionIds.length === 0 || filterPositionIds.includes(e.position?.positionId)
    return matchSearch && matchDept && matchPosition
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paginated  = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  // Positions available for the position filter — narrowed by selected depts,
  // sourced from the direct getPositions() fetch so brand-new positions with
  // zero employees assigned still show up.
  const availablePositions = filterDeptIds.length === 0
    ? allPositions
    : allPositions.filter(p => filterDeptIds.includes(p.department?.departmentId))

  const handleDeptFilterChange = newDeptIds => {
    setFilterDeptIds(newDeptIds)
    // Drop any selected position filters that no longer belong to the selected depts
    setFilterPositionIds(prev => prev.filter(pid => {
      const pos = allPositions.find(p => p.positionId === pid)
      return newDeptIds.length === 0 || newDeptIds.includes(pos?.department?.departmentId)
    }))
    setPage(1)
  }

  const handleChange = async e => {
    const { name, value } = e.target
    if (name === 'departmentId') {
      await handleDeptChange(value)
    } else if (name === 'positionId') {
      const selectedPos = positions.find(p => p.positionId === Number(value))
      setForm(f => ({
        ...f,
        positionId: value,
        salaryType: selectedPos?.payBasis || 'HOURLY',
        salaryRate: '',
        monthlyAllowanceOverride: '',
      }))
    } else if (name === 'salaryType') {
      setForm(f => ({ ...f, salaryType: value, salaryRate: '', monthlyAllowanceOverride: '' }))
    } else {
      setForm(f => ({ ...f, [name]: value }))
    }
  }

  const openAdd = () => {
    setForm(emptyForm)
    setPositions([])
    setError('')
    setShowAdd(true)
  }

  const buildPayload = (f, isEdit = false) => {
    const payload = {
      ...f,
      positionId:               f.positionId               || null,
      departmentId:             f.departmentId             || null,
      salaryRate:               f.salaryRate               !== '' ? Number(f.salaryRate)               : null,
      monthlyAllowanceOverride: f.monthlyAllowanceOverride !== '' ? Number(f.monthlyAllowanceOverride) : null,
      accountNumber:             f.paymentMethod === 'CASH' ? null : (f.accountNumber || null),
    }
    if (isEdit) delete payload.password
    return payload
  }

  const handleAdd = async e => {
    e.preventDefault()
    setError('')
    try {
      await createEmployee(buildPayload(form, false))
      setShowAdd(false)
      setForm(emptyForm)
      setSuccess('Employee added successfully.')
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create employee.')
    }
  }

  const openEdit = async emp => {
    setEditId(emp.employeeId)
    const deptId = emp.position?.department?.departmentId ?? ''
    setForm({
      firstName:                emp.firstName,
      lastName:                 emp.lastName,
      username:                 emp.username,
      password:                 '',
      email:                    emp.email                    || '',
      phone:                    emp.phone                    || '',
      address:                  emp.address                  || '',
      systemRole:               emp.systemRole,
      positionId:               emp.positionId               || '',
      departmentId:             deptId,
      hireDate:                 emp.hireDate,
      salaryType:               emp.salaryType               || 'HOURLY',
      salaryRate:               emp.salaryRate               ?? '',
      monthlyAllowanceOverride: emp.monthlyAllowanceOverride ?? '',
      paymentMethod:            emp.paymentMethod             || 'CASH',
      accountNumber:            emp.accountNumber             || '',
    })
    if (deptId) {
      try { const res = await getPositionsByDept(deptId); setPositions(res.data) }
      catch { setPositions([]) }
    } else setPositions([])
    setShowEdit(true)
    setError('')
  }

  const handleEdit = async e => {
    e.preventDefault()
    setError('')
    try {
      await updateEmployee(editId, buildPayload(form, true))
      setShowEdit(false)
      setSuccess('Employee updated successfully.')
      setRefresh(r => r + 1)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update employee.')
    }
  }

  const openDelete = emp => { setDeleteTarget(emp); setShowDeleteConfirm(true) }

  const handleDelete = async () => {
    try {
      await deleteEmployee(deleteTarget.employeeId)
      setShowDeleteConfirm(false)
      setDeleteTarget(null)
      setSuccess('Employee removed.')
      setRefresh(r => r + 1)
    } catch (err) {
      setShowDeleteConfirm(false)
      setError(err.response?.data?.message || 'Failed to delete employee.')
    }
  }

  const colCount = canSeeRole ? 12 : 11

  return (
    <Layout>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-blue-600">Employees</h2>
        <div className="flex gap-2">
          <button onClick={() => setShowImport(true)}
            className="border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
            <i className="bi bi-upload"></i> Batch Upload
          </button>
          <button onClick={openAdd}
            className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition">
            <i className="bi bi-plus-circle"></i> Add Employee
          </button>
        </div>
      </div>

      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          {success} <button onClick={() => setSuccess('')} className="text-green-500 hover:text-green-700">✕</button>
        </div>
      )}
      {error && !showAdd && !showEdit && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg flex justify-between">
          {error} <button onClick={() => setError('')}>✕</button>
        </div>
      )}

      <div className="mb-4 flex gap-3 flex-wrap items-center">
        <div className="relative">
          <i className="bi bi-search absolute left-3 top-2.5 text-gray-400 text-sm"></i>
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
            placeholder="Search by name or username"
            className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm w-72 focus:outline-none focus:ring-2 focus:ring-blue-300" />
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
          options={availablePositions}
          selected={filterPositionIds}
          onChange={ids => { setFilterPositionIds(ids); setPage(1) }}
          getKey={p => p.positionId}
          getLabel={p => p.title}
        />

        <span className="text-xs text-gray-400 ml-auto">
          {filtered.length} employee{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading...</div>
        ) : (
          <table className="w-full text-sm min-w-max">
            <thead className="bg-blue-600 text-white">
              <tr>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">First Name</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Last Name</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Username</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Email</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Position</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Department</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Salary</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Payment</th>
                {canSeeRole && <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Role</th>}
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Phone</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Hire Date</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((emp, i) => (
                <tr key={emp.employeeId}
                  className={`border-t border-gray-100 hover:bg-blue-50 transition-colors ${i % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                  <td className="px-4 py-3 text-center">{emp.firstName}</td>
                  <td className="px-4 py-3 text-center">{emp.lastName}</td>
                  <td className="px-4 py-3 text-center">{emp.username}</td>
                  <td className="px-4 py-3 text-center">{emp.email || '—'}</td>
                  <td className="px-4 py-3 text-center">{emp.position?.title || '—'}</td>
                  <td className="px-4 py-3 text-center">{emp.position?.department?.name || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <SalaryBadge
                      salaryType={emp.salaryType}
                      salaryRate={emp.salaryRate}
                      positionRate={emp.position?.hourlyRate}
                      monthlySalary={emp.position?.monthlySalary}
                      payBasis={emp.position?.payBasis}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <PaymentBadge paymentMethod={emp.paymentMethod} accountNumber={emp.accountNumber} />
                  </td>
                  {canSeeRole && (
                    <td className="px-4 py-3 text-center">
                      <span className="bg-blue-100 text-blue-700 text-xs font-semibold px-2 py-1 rounded-full">{emp.systemRole}</span>
                    </td>
                  )}
                  <td className="px-4 py-3 text-center">{emp.phone || '—'}</td>
                  <td className="px-4 py-3 text-center whitespace-nowrap">{emp.hireDate}</td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEdit(emp)}
                        className="bg-yellow-400 hover:bg-yellow-500 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition whitespace-nowrap">
                        <i className="bi bi-pencil"></i> Edit
                      </button>
                      <button onClick={() => openDelete(emp)}
                        className="bg-red-500 hover:bg-red-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium transition whitespace-nowrap">
                        <i className="bi bi-trash"></i> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr><td colSpan={colCount} className="text-center text-gray-400 italic py-10">No employees found.</td></tr>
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

      {showImport && (
        <ImportModal title="Batch Upload Employees"
          templateUrl="/api/employees/template"
          uploadUrl="/api/employees/import"
          onClose={() => setShowImport(false)}
          onSuccess={() => { setShowImport(false); setRefresh(r => r + 1) }}
        />
      )}

      {showAdd && <EmployeeModal title="Add Employee" form={form} onChange={handleChange}
        onSubmit={handleAdd} onClose={() => setShowAdd(false)} departments={departments}
        positions={positions} error={error} canSeeRole={canSeeRole} isEdit={false} />}

      {showEdit && <EmployeeModal title="Update Employee" form={form} onChange={handleChange}
        onSubmit={handleEdit} onClose={() => setShowEdit(false)} departments={departments}
        positions={positions} error={error} canSeeRole={canSeeRole} isEdit={true} />}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <i className="bi bi-exclamation-triangle text-red-500 text-lg"></i>
              </div>
              <h5 className="font-semibold text-gray-800 text-lg">Delete Employee</h5>
            </div>
            <p className="text-gray-600 text-sm mb-6">
              Are you sure you want to delete <strong>{deleteTarget?.firstName} {deleteTarget?.lastName}</strong>?
            </p>
            <div className="flex justify-end gap-3">
              <button onClick={() => { setShowDeleteConfirm(false); setDeleteTarget(null) }}
                className="px-4 py-2 rounded-lg border text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm font-medium">Delete</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}

function SalaryBadge({ salaryType, salaryRate, positionRate, monthlySalary, payBasis }) {
  const isMonthly = (salaryType === 'MONTHLY') || (payBasis === 'MONTHLY')

  if (isMonthly) {
    const rate = salaryRate || monthlySalary
    return (
      <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-700 text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap">
        <i className="bi bi-calendar-month"></i>
        {rate ? `₱${Number(rate).toLocaleString()}/mo` : 'Monthly'}
      </span>
    )
  }
  if (salaryRate) {
    return (
      <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap">
        <i className="bi bi-clock"></i> ₱{Number(salaryRate).toFixed(2)}/hr
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-500 text-xs font-medium px-2 py-1 rounded-full whitespace-nowrap">
      <i className="bi bi-briefcase"></i>
      {positionRate != null ? `₱${Number(positionRate).toFixed(2)}/hr` : 'Not set'}
    </span>
  )
}

function PaymentBadge({ paymentMethod, accountNumber }) {
  if (!paymentMethod || paymentMethod === 'CASH') {
    return (
      <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-600 text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap">
        <i className="bi bi-cash"></i> Cash
      </span>
    )
  }
  const bankColor = paymentMethod === 'BDO' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
  return (
    <span className={`inline-flex items-center gap-1 ${bankColor} text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap`}
      title={accountNumber ? `Acct: ${accountNumber}` : ''}>
      <i className="bi bi-bank"></i> {paymentMethod}{accountNumber ? ` • ${accountNumber}` : ''}
    </span>
  )
}

function EmployeeModal({ title, form, onChange, onSubmit, onClose, departments, positions, error, canSeeRole, isEdit }) {
  const positionObj = positions.find(p => p.positionId === Number(form.positionId)) ?? null

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h5 className="font-semibold text-gray-800 text-lg">{title}</h5>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>
        <form onSubmit={onSubmit} className="px-6 py-5">
          {error && <div className="mb-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>}
          <div className="grid grid-cols-2 gap-4">
            <Field label="First Name" name="firstName" value={form.firstName} onChange={onChange} required />
            <Field label="Last Name"  name="lastName"  value={form.lastName}  onChange={onChange} required />
            <Field label="Username"   name="username"  value={form.username}  onChange={onChange} required />

            {!isEdit ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="password" name="password" value={form.password} onChange={onChange}
                  required
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
            ) : (
              <div>
                <p className="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 h-full flex items-center">
                  <i className="bi bi-info-circle mr-1"></i>
                  To change this employee's password, use <strong className="ml-1">User Management → Reset Password</strong>.
                </p>
              </div>
            )}

            <Field label="Email" name="email" value={form.email} onChange={onChange} type="email" />
            <Field label="Phone" name="phone" value={form.phone} onChange={onChange} />
            <Field label="Hire Date" name="hireDate" value={form.hireDate} onChange={onChange} type="date" required />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
              <select name="departmentId" value={form.departmentId} onChange={onChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                <option value="">— Select Department —</option>
                {departments.map(d => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Position</label>
              <select name="positionId" value={form.positionId} onChange={onChange}
                disabled={!form.departmentId}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-gray-50 disabled:text-gray-400">
                <option value="">— Select Position —</option>
                {positions.map(p => <option key={p.positionId} value={p.positionId}>{p.title}</option>)}
              </select>
              {!form.departmentId && <p className="text-xs text-gray-400 mt-1">Select a department first</p>}
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Salary Type</label>
              <div className="grid grid-cols-2 gap-2">
                <SalaryTypeOption active={form.salaryType === 'HOURLY'} icon="bi-clock" label="Hourly"
                  desc="Paid per hour worked. Leave rate blank to use the Position's rate."
                  onClick={() => onChange({ target: { name: 'salaryType', value: 'HOURLY' } })} />
                <SalaryTypeOption active={form.salaryType === 'MONTHLY'} icon="bi-calendar-month" label="Monthly"
                  desc="Fixed salary per month, paid in two semi-monthly cutoffs."
                  onClick={() => onChange({ target: { name: 'salaryType', value: 'MONTHLY' } })} />
              </div>
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {form.salaryType === 'MONTHLY' ? 'Monthly Salary Override (₱)' : 'Hourly Rate Override (₱)'}
                <span className="text-gray-400 font-normal ml-1 text-xs">(optional — overrides position default)</span>
              </label>
              <input type="number" step="0.01" min="0" name="salaryRate" value={form.salaryRate} onChange={onChange}
                placeholder={form.salaryType === 'MONTHLY'
                  ? `Position default: ₱${positionObj?.monthlySalary?.toLocaleString() ?? '—'}/mo`
                  : `Position default: ₱${positionObj?.hourlyRate?.toFixed(2) ?? '—'}/hr`}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              {form.salaryType === 'MONTHLY' && form.salaryRate && (
                <p className="text-xs text-blue-600 mt-1">₱{(Number(form.salaryRate) / 2).toFixed(2)} per cutoff</p>
              )}
            </div>

            {form.salaryType === 'MONTHLY' && (
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Monthly Allowance Override (₱)
                  <span className="text-gray-400 font-normal ml-1 text-xs">(optional — overrides position allowance)</span>
                </label>
                <input type="number" step="0.01" min="0" name="monthlyAllowanceOverride"
                  value={form.monthlyAllowanceOverride} onChange={onChange}
                  placeholder={`Position default: ₱${positionObj?.monthlyAllowance?.toLocaleString() ?? '0'}/mo`}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                {form.monthlyAllowanceOverride && (
                  <p className="text-xs text-blue-600 mt-1">₱{(Number(form.monthlyAllowanceOverride) / 2).toFixed(2)} per cutoff</p>
                )}
              </div>
            )}

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Payment Method</label>
              <div className="grid grid-cols-3 gap-2">
                {['CASH', 'AUB', 'BDO'].map(method => (
                  <button key={method} type="button"
                    onClick={() => onChange({ target: { name: 'paymentMethod', value: method } })}
                    className={`text-sm font-medium px-3 py-2 rounded-lg border-2 transition
                      ${form.paymentMethod === method ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                    {method === 'CASH' ? <><i className="bi bi-cash"></i> Cash</> : <><i className="bi bi-bank"></i> {method}</>}
                  </button>
                ))}
              </div>
            </div>

            {(form.paymentMethod === 'AUB' || form.paymentMethod === 'BDO') && (
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {form.paymentMethod} Account Number <span className="text-red-500">*</span>
                </label>
                <input name="accountNumber" value={form.accountNumber} onChange={onChange} required
                  placeholder="Enter account number"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
            )}

            {canSeeRole && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <select name="systemRole" value={form.systemRole} onChange={onChange}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="SITE_ADMIN">SITE ADMIN</option>
                  <option value="CLERK">CLERK</option>
                  <option value="SUPER_ADMIN">SUPER ADMIN</option>
                </select>
              </div>
            )}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
              <textarea name="address" value={form.address} onChange={onChange} rows={2}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6 pt-4 border-t">
            <button type="button" onClick={onClose}
              className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition">Close</button>
            <button type="submit"
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition">
              {isEdit ? 'Update' : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function SalaryTypeOption({ active, icon, label, desc, onClick }) {
  return (
    <button type="button" onClick={onClick}
      className={`text-left p-3 rounded-lg border-2 transition ${active ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
      <p className={`text-sm font-semibold flex items-center gap-1.5 ${active ? 'text-blue-700' : 'text-gray-700'}`}>
        <i className={`bi ${icon}`}></i> {label}
      </p>
      <p className="text-xs text-gray-400 mt-0.5">{desc}</p>
    </button>
  )
}

function Field({ label, name, value, onChange, type = 'text', required = false }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input type={type} name={name} value={value} onChange={onChange} required={required}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
    </div>
  )
}