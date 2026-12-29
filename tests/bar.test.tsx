import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const NOW = Date.parse('2026-01-01T12:00:00Z')
const MINUTE = 60_000
const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const BAND = {
  plugin: 'prompt-bar',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const
const TOKENS = {
  input_tokens: 1,
  output_tokens: 1,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
}

/** Stands for the engine: figures, a prompt box and a model, all recorded. */
function world(on: On, draft = '') {
  const clock = mock.clock(on, { now: NOW })
  const seen = {
    clock,
    box: draft,
    calls: [] as { model: string; prompt: string }[],
    toasts: [] as string[],
    usage: {
      startedAt: NOW,
      context: { window: 200_000, tokens: 84_000, percent: 42 },
      rateLimits: [
        { kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-01-01T15:00:00Z' },
        { kind: 'seven_day', percentUsed: 91, resetsAt: '2026-01-05T00:00:00Z' },
      ],
      promptCache: { isWarm: true, expiresAt: NOW + 60 * MINUTE, ttl: '1h' },
    } as any,
    answer: (async () => ({
      isAnswered: true,
      text: '  Better prompt \n',
      usage: TOKENS,
    })) as () => Promise<any>,
  }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: seen.usage }))
  on('session.model', () => ({ value: 'claude-test' }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('prompt.read', () => ({ value: { text: seen.box, cursor: 0 } }))
  on('prompt.fill', (_, e) => {
    seen.box = e.text

    return { isFilled: true }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push((e as any).text)

    return { value: undefined } as any
  })
  on('model.complete', async (_, e) => {
    seen.calls.push({ model: e.model, prompt: e.prompt })

    return { value: await seen.answer() } as any
  })

  return seen
}

const textOf = async (ui: any) =>
  (await ui.findAll({ type: 'Text' })).map((one: any) => one.text).join(' | ')

test('shows all figures on every surface with no model call', async ($, on) => {
  const seen = world(on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...BAND, surface })
    const text = await textOf(ui)
    for (const part of ['ctx 42%', '5h 24%', '7d 91%', 'cache warm 60m']) {
      expect(text).toContain(part)
    }
    const svgs = await ui.findAll({ type: 'Svg' })
    expect(svgs).toHaveLength(surface === 'terminal' ? 0 : 3)
    if (surface === 'terminal') expect(text).toContain('◑')
    else expect(svgs[2]?.props.alt).toBe('7-day limit: 91% used')
    await ui.unmount()
  }
  expect(seen.calls).toHaveLength(0)
})

test('counts down by itself, then goes cold', async ($, on) => {
  const seen = world(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await seen.clock.advance(13 * MINUTE)
  expect(await textOf(ui)).toContain('cache warm 47m')
  await seen.clock.advance(47 * MINUTE)
  expect(await textOf(ui)).toContain('cache cold')
  expect(seen.calls).toHaveLength(0)
  await ui.unmount()
})

test('missing or expired readings show a dash, never a made-up number', async ($, on) => {
  const seen = world(on)
  seen.usage = {
    startedAt: NOW,
    context: { window: 200_000 },
    rateLimits: [
      { kind: 'five_hour', percentUsed: 80, resetsAt: '2026-01-01T11:00:00Z' },
    ],
  }
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const text = await textOf(ui)
  for (const part of ['ctx –', '5h –', '7d –', 'cache cold']) {
    expect(text).toContain(part)
  }
  await ui.unmount()
})

test('Master prompt puts one rewrite in the box, on every surface', async ($, on) => {
  const seen = world(on)
  for (const surface of SURFACES) {
    seen.box = 'fix login'
    seen.calls = []
    const ui = await $.ui.mount({ ...BAND, surface })
    await ui.press({ key: 'master-prompt' })
    expect(seen.box).toBe('Better prompt')
    expect(seen.calls).toHaveLength(1)
    expect(seen.calls[0]?.model).toBe('claude-test')
    expect(seen.calls[0]?.prompt).toContain('fix login')
    expect((await ui.find({ key: 'master-prompt' }))?.props.label).toBe('Master prompt')
    await ui.unmount()
  }
})

test('an empty box makes no model call', async ($, on) => {
  const seen = world(on, '  \n')
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.press({ key: 'master-prompt' })
  expect(seen.calls).toHaveLength(0)
  expect(seen.toasts[0]).toContain('Type a draft first')
  await ui.unmount()
})

test('a failed, cut or empty reply leaves the draft alone', async ($, on) => {
  const seen = world(on, 'draft')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const replies = [
    { isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded', usage: TOKENS },
    { isAnswered: true, text: 'half', usage: { ...TOKENS, output_tokens: 16_000 } },
    { isAnswered: true, text: '  ', usage: TOKENS },
  ]
  for (const reply of replies) {
    seen.answer = async () => reply
    await ui.press({ key: 'master-prompt' })
    expect(seen.box).toBe('draft')
  }
  expect(seen.toasts[0]).toContain('overloaded')
  await ui.unmount()
})

test('typing during the rewrite is never overwritten', async ($, on) => {
  const seen = world(on, 'draft')
  seen.answer = async () => {
    seen.box = 'draft, and more'

    return { isAnswered: true, text: 'Better', usage: TOKENS }
  }
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master-prompt' })
  expect(seen.box).toBe('draft, and more')
  await ui.unmount()
})

test('a second press while rewriting does nothing', async ($, on) => {
  const seen = world(on, 'draft')
  let finish = () => {}
  const wait = new Promise<void>(done => (finish = done))
  seen.answer = async () => {
    await wait

    return { isAnswered: true, text: 'Better', usage: TOKENS }
  }
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const first = ui.press({ key: 'master-prompt' })
  await ui.press({ key: 'master-prompt' })
  finish()
  await first
  expect(seen.calls).toHaveLength(1)
  expect(seen.box).toBe('Better')
  await ui.unmount()
})

test('an attachment placeholder the model dropped is put back', async ($, on) => {
  const seen = world(on, 'match [Image #1] please')
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.press({ key: 'master-prompt' })
  expect(seen.box).toBe('Better prompt\n[Image #1]')
  await ui.unmount()
})
