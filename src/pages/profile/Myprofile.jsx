import { useState } from 'react'
import Layout from '../../components/Layout'
import { getUser } from '../../services/authService'
import axios from 'axios'



export default function MyProfile() {
  const user = getUser()
  const [tab, setTab] = useState('info')

  return (
    <Layout>
      <h2 className="text-2xl font-semibold text-blue-600 mb-6">My Profile</h2>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 mb-6">
        {[
          { id: 'info',     icon: 'bi-person-circle', label: 'Profile Info' },
          { id: 'password', icon: 'bi-lock',           label: 'Change Password' },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium border-b-2 transition
              ${tab === t.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            <i className={`bi ${t.icon}`}></i> {t.label}
          </button>
        ))}
      </div>

      {tab === 'info'     && <ProfileInfo     user={user} />}
      {tab === 'password' && <ChangePassword />}
    </Layout>
  )
}

// ── Profile Info ─────────────────────────────────────────────────────────────
function ProfileInfo({ user }) {
  const fields = [
    { label: 'Full Name',   value: user?.fullName   },
    { label: 'Username',    value: user?.username   },
    { label: 'System Role', value: user?.systemRole },
    { label: 'Employee ID', value: `#${user?.employeeId}` },
  ]

  return (
    <div className="max-w-lg">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-gray-100">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center text-white text-2xl font-bold shadow">
            {user?.fullName?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
          </div>
          <div>
            <p className="text-lg font-semibold text-gray-800">{user?.fullName}</p>
            <p className="text-sm text-gray-400">@{user?.username}</p>
          </div>
        </div>

        <div className="space-y-4">
          {fields.map(f => (
            <div key={f.label} className="flex justify-between items-center py-2 border-b border-gray-50">
              <span className="text-sm text-gray-500">{f.label}</span>
              <span className="text-sm font-medium text-gray-800">{f.value || '—'}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4">
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold
            ${user?.systemRole === 'SUPER_ADMIN' ? 'bg-purple-100 text-purple-700'
            : user?.systemRole === 'CLERK'       ? 'bg-blue-100 text-blue-700'
            : user?.systemRole === 'SITE_ADMIN'  ? 'bg-green-100 text-green-700'
            : 'bg-gray-100 text-gray-600'}`}>
            <i className="bi bi-shield-check"></i>
            {user?.systemRole}
          </span>
        </div>
      </div>
    </div>
  )
}

// ── Change Password ───────────────────────────────────────────────────────────
function ChangePassword() {
  const [form, setForm]       = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [success, setSuccess] = useState('')
  const [error, setError]     = useState('')
  const [loading, setLoading] = useState(false)
  const [show, setShow]       = useState({ current: false, new: false, confirm: false })

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  const toggleShow   = key => setShow(s => ({ ...s, [key]: !s[key] }))

  const handleSubmit = async e => {
    e.preventDefault()
    setError(''); setSuccess('')

    if (form.newPassword !== form.confirmPassword) {
      setError('New passwords do not match.'); return
    }
    if (form.newPassword.length < 6) {
      setError('New password must be at least 6 characters.'); return
    }

    setLoading(true)
    try {
      const token = localStorage.getItem('token')
      await axios.post(
        `/api/auth/change-password`,
        { currentPassword: form.currentPassword, newPassword: form.newPassword },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setSuccess('Password changed successfully!')
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to change password.')
    } finally {
      setLoading(false)
    }
  }

  const strength = pw => {
    if (!pw) return { label: '', color: '' }
    if (pw.length < 6)  return { label: 'Too short', color: 'text-red-500' }
    if (pw.length < 8)  return { label: 'Weak',      color: 'text-orange-500' }
    if (/[^a-zA-Z0-9]/.test(pw) && pw.length >= 10)
                        return { label: 'Strong',    color: 'text-green-600' }
    return { label: 'Fair', color: 'text-yellow-500' }
  }

  const str = strength(form.newPassword)

  return (
    <div className="max-w-md">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h3 className="font-semibold text-gray-700 mb-5 flex items-center gap-2">
          <i className="bi bi-shield-lock text-blue-600"></i>
          Change Your Password
        </h3>

        {success && (
          <div className="mb-4 bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg flex items-center gap-2">
            <i className="bi bi-check-circle"></i> {success}
          </div>
        )}
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg flex items-center gap-2">
            <i className="bi bi-exclamation-circle"></i> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Current password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Current Password</label>
            <div className="relative">
              <input type={show.current ? 'text' : 'password'}
                name="currentPassword" value={form.currentPassword} onChange={handleChange} required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              <button type="button" onClick={() => toggleShow('current')}
                className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600">
                <i className={`bi ${show.current ? 'bi-eye-slash' : 'bi-eye'}`}></i>
              </button>
            </div>
          </div>

          {/* New password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
            <div className="relative">
              <input type={show.new ? 'text' : 'password'}
                name="newPassword" value={form.newPassword} onChange={handleChange} required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              <button type="button" onClick={() => toggleShow('new')}
                className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600">
                <i className={`bi ${show.new ? 'bi-eye-slash' : 'bi-eye'}`}></i>
              </button>
            </div>
            {form.newPassword && (
              <p className={`text-xs mt-1 ${str.color}`}>
                Password strength: {str.label}
              </p>
            )}
          </div>

          {/* Confirm password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Confirm New Password</label>
            <div className="relative">
              <input type={show.confirm ? 'text' : 'password'}
                name="confirmPassword" value={form.confirmPassword} onChange={handleChange} required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              <button type="button" onClick={() => toggleShow('confirm')}
                className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600">
                <i className={`bi ${show.confirm ? 'bi-eye-slash' : 'bi-eye'}`}></i>
              </button>
            </div>
            {form.confirmPassword && form.newPassword !== form.confirmPassword && (
              <p className="text-xs mt-1 text-red-500">Passwords do not match.</p>
            )}
          </div>

          <button type="submit" disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium py-2.5 rounded-lg transition mt-2">
            {loading ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  )
}