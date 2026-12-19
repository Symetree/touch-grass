import {
  Thermometer, ThermometerSnowflake, ThermometerSun,
  DropletOff, Droplets, Sprout, ZodiacAquarius, Wind, Radiation, Feather,
} from 'lucide-react'

// Glyphs live here, not in plots.js — game/ stays Node-testable.
// Weather owns cloud / sun / Snowflake; these never do. Colour tints icon
// and label together; the · between parts stays muted.
const CLIMATE_ICON = {
  Thermometer,
  ThermometerSnowflake,
  ThermometerSun,
  DropletOff,
  Droplets,
  Sprout,
  ZodiacAquarius,
  Wind,
  Radiation,
  Feather,
}
const CLIMATE_ICON_TONE = {
  Temperate:     'text-teal-300',
  Hot:           'text-orange-300',
  Cold:          'text-indigo-300',
  Waterlogged:   'text-sky-400',
  Arid:          'text-amber-200',
  Rich:          'text-lime-400',
  Barren:        'text-amber-500',
  Windswept:     'text-cyan-300',
  Irradiated:    'text-yellow-400',
  'Low gravity': 'text-violet-300',
}

export function ClimateStrip({ parts, iconsOnly = false }) {
  const title = parts.map((p) => p.label).join(' · ')
  return (
    <span
      className="inline-flex min-w-0 items-center gap-1 overflow-hidden text-[10px] leading-none text-muted-foreground"
      title={title}
      aria-label={title}
    >
      {parts.map((part, i) => {
        const Icon = part.icon ? CLIMATE_ICON[part.icon] : null
        const tone = CLIMATE_ICON_TONE[part.label] || 'text-muted-foreground'
        return (
          <span key={part.axis ?? 'mild'} className={`inline-flex shrink-0 items-center gap-0.5 ${tone}`}>
            {i > 0 && !iconsOnly && <span className="pr-0.5 text-muted-foreground" aria-hidden>·</span>}
            {Icon && <Icon className="size-3" aria-hidden />}
            {!iconsOnly && <span>{part.label}</span>}
          </span>
        )
      })}
    </span>
  )
}
