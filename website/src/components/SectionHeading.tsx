import { Reveal } from './Reveal'

const ALIGN = {
  left: { box: 'items-start text-left', max: '' },
  center: { box: 'items-center text-center', max: 'mx-auto' },
  right: { box: 'items-end text-right', max: 'ml-auto' }
} as const

/**
 * Section headline: a heavy, tightly set Inter display title sized to the page width (about 3vw) (the optical-size axis switches to the Display cut at
 * this size), a muted sub line, and a slot for chips or actions underneath.
 * `size="md"` is for narrow columns. Colours come from the white/black utilities, so it follows .light and dark.
 */
export function SectionHeading({
  title,
  text,
  align = 'center',
  size = 'lg',
  children,
  className = ''
}: {
  title: string
  text?: string
  align?: keyof typeof ALIGN
  size?: 'lg' | 'md'
  children?: React.ReactNode
  className?: string
}) {
  const a = ALIGN[align]
  const big = size === 'lg'
  return (
    <Reveal className={`flex flex-col ${a.box} ${className}`}>
      <h2
        className={`text-balance font-bold leading-[1.04] tracking-[-0.05em] ${a.max} ${big ? 'max-w-[16em] text-[clamp(1.9rem,3vw,3.75rem)]' : 'text-[clamp(1.6rem,2.3vw,2.4rem)]'}`}
        style={{ fontFeatureSettings: '"ss01", "cv11"' }}
      >
        {title}
      </h2>
      {text && (
        <p className={`text-pretty text-white/60 ${a.max} ${big ? 'mt-2.5 max-w-[36em] text-[clamp(0.95rem,1.1vw,1.25rem)] leading-[1.45]' : 'mt-3 max-w-[24em] text-[14px] leading-[1.5]'}`}>{text}</p>
      )}
      {children && <div className="mt-6">{children}</div>}
    </Reveal>
  )
}
