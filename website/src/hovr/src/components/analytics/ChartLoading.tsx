/** Chart placeholder: a skeleton area with a shimmer sweeping across and a small "Loading" tag. */
const LINE = 'M0 70C40 70 40 38 80 38S120 82 160 82 200 30 240 30 280 62 320 62 360 18 400 18 440 56 480 56 520 40 560 40 600 66 640 66'

export function ChartLoading({ label = 'Loading' }: { label?: string }) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <div className="as-loading" role="status" aria-label={label}>
      <svg viewBox="0 0 640 120" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="as-shine">
            <stop offset="0" stopColor="#fff" stopOpacity="0.12" />
            <stop offset="0.5" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.12" />
          </linearGradient>
          <mask id="as-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="120">
            <rect width="640" height="120" fill="url(#as-shine)">
              {!still && <animate attributeName="x" from="-640" to="1280" dur="2s" repeatCount="indefinite" />}
            </rect>
          </mask>
        </defs>
        {/* always visible, so the card is never blank between sweeps */}
        <path d={`${LINE}V120H0Z`} fill="#fff" fillOpacity="0.03" />
        <path d={LINE} fill="none" stroke="#fff" strokeOpacity="0.1" vectorEffect="non-scaling-stroke" />
        <g mask="url(#as-mask)">
          <path d={`${LINE}V120H0Z`} fill="#fff" fillOpacity="0.07" />
          <path d={LINE} fill="none" stroke="#fff" strokeOpacity="0.55" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <span>
        <i />
        {label}
      </span>
    </div>
  )
}
