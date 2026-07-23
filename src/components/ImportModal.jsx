import { useRef, useState } from 'react'
import axios from 'axios'

export default function ImportModal({ title, templateUrl, uploadUrl, onClose, onSuccess }) {
  const fileRef             = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError]   = useState('')

  const handleDownload = async () => {
    const token = localStorage.getItem('token')
    const res   = await fetch(`${templateUrl}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    if (!res.ok) { alert('Failed to download template.'); return }
    const blob = await res.blob()
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = templateUrl.split('/').pop() + '.xlsx'
    a.click()
  }

  const handleUpload = async e => {
    e.preventDefault()
    const file = fileRef.current?.files[0]
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const token    = localStorage.getItem('token')
      const formData = new FormData()
      formData.append('file', file)
      const res = await axios.post(`${uploadUrl}`, formData, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
      })
      setResult(res.data)
      onSuccess()
    } catch (err) {
      setError(err.response?.data?.message || 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h5 className="font-semibold text-gray-800 text-lg">{title}</h5>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        {!result ? (
          <form onSubmit={handleUpload} className="px-6 py-5">
            {error && (
              <div className="mb-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-lg border border-red-200">{error}</div>
            )}
            <div className="mb-4">
              <button type="button" onClick={handleDownload}
                className="w-full border border-blue-600 text-blue-600 hover:bg-blue-50 text-sm font-medium px-4 py-2 rounded-lg flex items-center justify-center gap-2 transition mb-3">
                <i className="bi bi-download"></i> Download Template First
              </button>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Upload Filled Template (.xlsx)
              </label>
              <input type="file" ref={fileRef} accept=".xlsx,.xls" required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t">
              <button type="button" onClick={onClose}
                className="px-5 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={uploading}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium">
                {uploading ? 'Uploading...' : 'Upload'}
              </button>
            </div>
          </form>
        ) : (
          <div className="px-6 py-5">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-green-700">{result.imported}</p>
                <p className="text-xs text-green-600 mt-1">Imported</p>
              </div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-yellow-700">{result.skipped}</p>
                <p className="text-xs text-yellow-600 mt-1">Skipped</p>
              </div>
            </div>
            {result.errors?.length > 0 && (
              <div className="mb-3">
                <p className="text-xs font-semibold text-gray-600 mb-1">Issues:</p>
                <div className="bg-red-50 rounded-lg px-3 py-2 max-h-32 overflow-y-auto">
                  {result.errors.map((e, i) => <p key={i} className="text-xs text-red-600">{e}</p>)}
                </div>
              </div>
            )}
            <div className="flex justify-end pt-4 border-t">
              <button onClick={onClose}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium">Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}