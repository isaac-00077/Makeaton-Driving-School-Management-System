const IST_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

export function formatDateTimeIST(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return `${IST_FORMATTER.format(date)} IST`
}

export function formatDateIST(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return IST_DATE_FORMATTER.format(date)
}

export function formatTime12Hour(timeStr) {
  if (!timeStr) return '—'
  const parts = timeStr.split(':')
  if (parts.length < 2) return timeStr
  const hour24 = Number(parts[0])
  const minute = parts[1]
  if (Number.isNaN(hour24)) return timeStr
  const suffix = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 || 12
  return `${hour12}:${minute} ${suffix}`
}

export function toTimeInputValue(timeStr) {
  if (!timeStr) return ''
  return timeStr.slice(0, 5)
}

export function toBackendTime(timeInput) {
  if (!timeInput || !timeInput.trim()) return null
  const trimmed = timeInput.trim()
  return trimmed.length === 5 ? `${trimmed}:00` : trimmed
}

export function formatLabel(value) {
  if (!value) return '—'
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
