import { useState, useRef, useEffect } from 'react'

/**
 * Generic multi-select dropdown with checkboxes.
 * options: array of any shape — use getKey/getLabel to extract id/display text.
 * selected: array of keys currently checked.
 * onChange: (newSelectedArray) => void
 */
export default function MultiSelectDropdown({
  label,
  options,
  selected,
  onChange,
  getKey = o => o.value,
  getLabel = o => o.label,
  placeholder = 'All',
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const handler = e => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const toggle = key => {
    onChange(selected.includes(key) ? selected.filter(k => k !== key) : [...selected, key])
  }

  const clearAll = () => onChange([])

  const summary =
    selected.length === 0
      ? placeholder
      : selected.length === 1
        ? getLabel(options.find(o => String(getKey(o)) === String(selected[0]))) ?? '1 selected'
        : `${selected.length} selected`

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 flex items-center gap-2 bg-white hover:bg-gray-50 min-w-[10rem] justify-between"
      >
        <span className="truncate text-gray-700">
          {label ? `${label}: ` : ''}{summary}
        </span>
        <i className={`bi bi-chevron-down text-xs text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}></i>
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-56 bg-white border border-gray-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          <div className="flex justify-between items-center px-3 py-2 border-b border-gray-100 sticky top-0 bg-white">
            <span className="text-xs font-semibold text-gray-500">{label}</span>
            {selected.length > 0 && (
              <button type="button" onClick={clearAll} className="text-xs text-blue-600 hover:underline">
                Clear
              </button>
            )}
          </div>
          {options.length === 0 && (
            <p className="px-3 py-3 text-xs text-gray-400 italic">No options available.</p>
          )}
          {options.map(o => {
            const key = getKey(o)
            const checked = selected.includes(key) || selected.includes(String(key))
            return (
              <label key={key} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(key)}
                  className="w-4 h-4 accent-blue-600"
                />
                <span className="text-gray-700 truncate">{getLabel(o)}</span>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}