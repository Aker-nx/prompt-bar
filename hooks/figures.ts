import type { SessionUsage } from 'claude-code'

/** One ring: `percent` is undefined while Claude Code has no reading. */
export type Ring = { label: string; name: string; percent?: number }
export type Figures = { rings: Ring[]; minutesWarm: number }

/** Turns Claude Code's own usage figures into what the bar shows. */
export function figuresOf(usage: SessionUsage, now: number): Figures {
  const limit = (kind: string) => {
    const found = usage.rateLimits.find(one => one.kind === kind)
    // Past its reset time the last reading describes a window that has ended.
    const isOver =
      found?.resetsAt !== undefined && Date.parse(found.resetsAt) <= now

    return found && !isOver ? Math.round(found.percentUsed) : undefined
  }
  const cache = usage.promptCache
  const msWarm = cache?.isWarm ? (cache.expiresAt ?? now) - now : 0

  return {
    rings: [
      { label: 'ctx', name: 'Context window', percent: usage.context.percent },
      { label: '5h', name: '5-hour limit', percent: limit('five_hour') },
      { label: '7d', name: '7-day limit', percent: limit('seven_day') },
    ],
    minutesWarm: Math.max(0, Math.ceil(msWarm / 60_000)),
  }
}

export const percentText = (percent?: number) =>
  percent === undefined ? '–' : `${percent}%`

/** The terminal's ring: empty and full are kept for (almost) none and all. */
export function glyphOf(percent = 0): string {
  if (percent <= 0) return '○'
  if (percent >= 95) return '●'

  return percent < 37.5 ? '◔' : percent < 62.5 ? '◑' : '◕'
}

export const levelOf = (percent = 0) =>
  percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'success'

// An SVG cannot read theme colors: these read on light and dark alike.
const INK = { success: '#3d9a63', warning: '#d08a1d', error: '#d64545' }

export function ringSvg(percent = 0): string {
  const length = 2 * Math.PI * 6
  const filled = (Math.min(100, Math.max(0, percent)) / 100) * length
  const circle = 'cx="8" cy="8" r="6" fill="none" stroke-width="3"'
  const arc =
    filled > 0
      ? `<circle ${circle} stroke="${INK[levelOf(percent)]}" stroke-dasharray="${filled.toFixed(2)} ${length.toFixed(2)}" transform="rotate(-90 8 8)"/>`
      : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle ${circle} stroke="#808080" stroke-opacity="0.3"/>${arc}</svg>`
}
