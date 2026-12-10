import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'voice-button', surface: 'terminal', component: 'AbovePrompt' } as const
const PROPS = { isWorking: false, hasSurvey: false } as never

/** Voice on in tap mode and a prompt box holding `typed`. */
const world = (on: any, typed: string) => {
  const box = { text: typed }
  const fills: string[] = []
  on('env.get', ($: any, e: any) => ({ value: e.name === 'HOME' ? '/home/me' : undefined }) as never)
  on('fs.read', () => ({ value: JSON.stringify({ voice: { enabled: true, mode: 'tap' } }) }) as never)
  on('ui.invalidate', () => ({ value: undefined }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  on('session.start', () => ({ cwd: '/repo' }) as never)
  on('session.info', () => ({ value: { platform: 'macos' } }) as never)
  on('command.run', () => ({ value: { text: '' } }) as never)
  on('prompt.read', () => ({ value: { text: box.text, cursor: box.text.length } }) as never)
  on('prompt.fill', ($: any, e: any) => {
    fills.push(e.text)
    box.text = e.mode === 'replace' ? e.text : box.text + e.text
    return { isFilled: true, text: box.text, cursor: box.text.length } as never
  })
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  on('prompt.submit', ($: any, e: any) => ({ text: e.text }) as never)
  on('prompt.edit', ($: any, e: any) => ({ text: e.text.slice(0, e.start) + e.inputText + e.text.slice(e.end), cursor: e.start + e.inputText.length }) as never)
  return { box, fills }
}

const press = async ($: any) => {
  const ui = await $.ui.mount({ ...BAND, props: PROPS })
  await ui.press({ key: 'voice-record' })
  await ui.unmount()
}

const submit = ($: any, text: string) => $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } } as never)

test('a typed draft is set aside for the recording and goes in front of it', async ($, on) => {
  const { box } = world(on, 'Fix the login bug.')
  await $.session.start({ cwd: '/repo' } as never)
  await press($)
  expect(box.text).toBe('')
  expect((await submit($, 'It fails on Safari.')).text).toBe('Fix the login bug. It fails on Safari.')
  // Only once: the next prompt is the person's alone.
  expect((await submit($, 'Thanks.')).text).toBe('Thanks.')
})

test('with an empty box the recording is sent as it is', async ($, on) => {
  const { fills } = world(on, '')
  await $.session.start({ cwd: '/repo' } as never)
  await press($)
  expect(fills).toEqual([])
  expect((await submit($, 'Hello.')).text).toBe('Hello.')
})

test('typing again without a recording puts the draft back first', async ($, on) => {
  world(on, 'Fix the login bug.')
  await $.session.start({ cwd: '/repo' } as never)
  await press($)
  const r = await $.prompt.edit({ origin: { kind: 'composer' }, text: '', cursor: 0, start: 0, end: 0, inputText: 'x' } as never)
  expect(r.text).toBe('Fix the login bug. x')
  expect(r.cursor).toBe(r.text.length)
  expect((await submit($, 'Next.')).text).toBe('Next.')
})

test('turning voice off puts the draft back in the box', async ($, on) => {
  const { box } = world(on, 'Fix the login bug.')
  await $.session.start({ cwd: '/repo' } as never)
  await press($)
  const ui = await $.ui.mount({ ...BAND, props: PROPS })
  await ui.press({ key: 'voice-off' })
  await ui.unmount()
  expect(box.text).toBe('Fix the login bug.')
})
