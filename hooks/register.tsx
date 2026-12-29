import type { EngineInterface, Register } from 'claude-code'

import { figuresOf, glyphOf, levelOf, percentText, ringSvg } from './figures'
import { masterPrompt } from './master-prompt'

const TICK_MS = 15_000

let drawn = ''
let isRewriting = false

async function readFigures($: EngineInterface) {
  return figuresOf(await $.session.usage(), await $.clock.now())
}

/** Redraws only when a figure on the bar moved. */
async function refresh($: EngineInterface) {
  if (JSON.stringify(await readFigures($)) !== drawn) {
    $.ui.invalidate('ui.render')
  }
}

async function rewrite($: EngineInterface) {
  if (isRewriting) return
  isRewriting = true
  $.ui.invalidate('ui.render')

  try {
    $.ui.toast(await masterPrompt($))
  } catch {
    $.ui.toast('Master prompt failed. Your draft is unchanged.')
  } finally {
    isRewriting = false
    $.ui.invalidate('ui.render')
  }
}

export const register: Register = on => {
  on('session.start', ($, e, next) => {
    $.clock.every(TICK_MS, () => refresh($))

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const figures = await readFigures($)
    drawn = JSON.stringify(figures)
    const { rings, minutesWarm } = figures
    const { Box, Button, Text } = $.ui.resolve(e)

    const ringOf = (percent?: number, name = '') => {
      if (e.surface === 'terminal') {
        return <Text color={levelOf(percent)}>{glyphOf(percent)}</Text>
      }
      const { Svg } = $.ui.resolve(e)
      const alt = `${name}: ${percentText(percent)} used`

      return <Svg source={ringSvg(percent)} alt={alt} width={16} height={16} />
    }

    return (
      <Box flexWrap="wrap" alignItems="center" columnGap={2}>
        {rings.map(({ label, name, percent }) => (
          <Box alignItems="center" gap={1}>
            {ringOf(percent, name)}
            <Text tabular>
              {label} {percentText(percent)}
            </Text>
          </Box>
        ))}
        {minutesWarm > 0 ? (
          <Text tabular color="success">
            cache warm {minutesWarm}m
          </Text>
        ) : (
          <Text dimColor>cache cold</Text>
        )}
        <Button
          key="master-prompt"
          hotkey="m"
          label={isRewriting ? 'Rewriting…' : 'Master prompt'}
          onPress={() => rewrite($)}
        />
      </Box>
    )
  })
}
