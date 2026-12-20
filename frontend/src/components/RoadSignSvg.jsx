export function RoadSignSvg({ signKey, className = 'h-16 w-16' }) {
  if (!signKey) return null

  switch (signKey) {
    case 'stop':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Stop sign">
          <polygon
            points="30,6 70,6 94,30 94,70 70,94 30,94 6,70 6,30"
            fill="#dc2626"
            stroke="#ffffff"
            strokeWidth="4"
          />
          <text x="50" y="57" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="800" fontFamily="sans-serif">
            STOP
          </text>
        </svg>
      )
    case 'give_way':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Give way sign">
          <polygon
            points="8,14 92,14 50,88"
            fill="#ffffff"
            stroke="#dc2626"
            strokeWidth="9"
            strokeLinejoin="round"
          />
          <text x="50" y="42" textAnchor="middle" fill="#1e293b" fontSize="11" fontWeight="700" fontFamily="sans-serif">
            GIVE
          </text>
          <text x="50" y="55" textAnchor="middle" fill="#1e293b" fontSize="11" fontWeight="700" fontFamily="sans-serif">
            WAY
          </text>
        </svg>
      )
    case 'no_entry':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="No entry sign">
          <circle cx="50" cy="50" r="42" fill="#dc2626" stroke="#ffffff" strokeWidth="4" />
          <rect x="20" y="42" width="60" height="16" rx="3" fill="#ffffff" />
        </svg>
      )
    case 'no_horn':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="No horn sign">
          <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="8" />
          <path d="M30 56 L42 56 L58 66 L58 34 L42 44 L30 44 Z" fill="#1e293b" />
          <path d="M64 43 Q70 50 64 57" fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
          <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="8" />
        </svg>
      )
    case 'turn_right':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Compulsory turn right sign">
          <circle cx="50" cy="50" r="42" fill="#2563eb" />
          <path d="M34 72 L34 44 L62 44" fill="none" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          <polygon points="56,30 78,44 56,58" fill="#ffffff" />
        </svg>
      )
    case 'straight_only':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Ahead only sign">
          <circle cx="50" cy="50" r="42" fill="#2563eb" />
          <rect x="44" y="38" width="12" height="36" rx="2" fill="#ffffff" />
          <polygon points="50,20 30,44 70,44" fill="#ffffff" />
        </svg>
      )
    case 'no_uturn':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="No U-turn sign">
          <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="8" />
          <path d="M36 68 L36 42 A14 14 0 0 1 64 42 L64 56" fill="none" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />
          <polygon points="55,54 73,54 64,68" fill="#1e293b" />
          <line x1="23" y1="23" x2="77" y2="77" stroke="#dc2626" strokeWidth="8" />
        </svg>
      )
    case 'speed_40':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Speed limit 40 sign">
          <circle cx="50" cy="50" r="41" fill="#ffffff" stroke="#dc2626" strokeWidth="9" />
          <text x="50" y="61" textAnchor="middle" fill="#0f172a" fontSize="34" fontWeight="800" fontFamily="sans-serif">
            40
          </text>
        </svg>
      )
    case 'amber_light':
      return (
        <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Amber traffic light">
          <rect x="30" y="8" width="40" height="84" rx="10" fill="#1e293b" />
          <circle cx="50" cy="26" r="10" fill="#475569" />
          <circle cx="50" cy="50" r="11" fill="#f59e0b" />
          <circle cx="50" cy="74" r="10" fill="#475569" />
        </svg>
      )
    default:
      return null
  }
}
