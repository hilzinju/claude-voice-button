import { expect, mock, test } from 'claude-code/testing'

const BAND = { plugin: 'voice-button', surface: 'terminal', component: 'AbovePrompt' } as const
const PROPS = { isWorking: false, hasSurvey: false } as never

const label = async ($: any) => {
  const ui = await $.ui.mount({ ...BAND, props: PROPS })
  const text = (await ui.find({ key: 'voice-record' }))?.props.label
  await ui.unmount()
  return text
}

/** Claude Code's own settings.json as the mod reads it, on the given platform; returns the model prompts and process runs. */
const world = (on: any, json: object, platform = 'macos', exitCode = (argv: string[]) => 0, stored: Record<string, unknown> = {}) => {
  const asked: string[] = []
  const runs: string[] = []
  mock.store(on, stored)
  on('env.get', ($: any, e: any) => ({ value: e.name === 'HOME' ? '/home/me' : undefined }) as never)
  on('fs.read', () => ({ value: JSON.stringify(json) }) as never)
  on('ui.invalidate', () => ({ value: undefined }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  on('session.start', () => ({ cwd: '/repo' }) as never)
  on('session.info', () => ({ value: { platform } }) as never)
  on('model.complete', ($: any, e: any) => {
    asked.push(String(e.prompt))
    return { value: { isAnswered: true, text: JSON.stringify({ record: '🎤 Enregistrer' }), usage: {}, model: 'haiku' } } as never
  })
  on('process.run', ($: any, e: any) => {
    runs.push(e.argv[0])
    return { value: { exitCode: exitCode(e.argv), stdout: '', stderr: '' } } as never
  })
  return { asked, runs }
}

for (const [language, expected] of [['en', '🎤 Record'], ['de', '🎤 Aufnahme']] as const) {
  test(`option ${language} wins over Claude Code's language`, { options: { language } }, async ($, on) => {
    world(on, { language: language === 'de' ? 'english' : 'german' })
    await $.session.start({ cwd: '/repo' } as never)
    expect(await label($)).toBe(expected)
  })
}

for (const [claudeLanguage, expected] of [['german', '🎤 Aufnahme'], ['Deutsch', '🎤 Aufnahme'], ['english', '🎤 Record'], [undefined, '🎤 Record']] as const) {
  test(`auto follows Claude Code's language: ${claudeLanguage}`, { options: { language: 'auto' } }, async ($, on) => {
    world(on, claudeLanguage ? { language: claudeLanguage } : {})
    await $.session.start({ cwd: '/repo' } as never)
    expect(await label($)).toBe(expected)
  })
}

test('any other language is translated by the model and stored', { options: { language: 'auto' } }, async ($, on) => {
  const { asked } = world(on, { language: 'français' })
  await $.session.start({ cwd: '/repo' } as never)
  expect(await label($)).toBe('🎤 Enregistrer')
  expect(asked.length).toBe(1)
  expect(asked[0]).toContain('français')
})

test('a stored translation is used without asking the model again', { options: { language: 'français' } }, async ($, on) => {
  const { asked } = world(on, {}, 'macos', () => 0, { 'texts:français': { record: '🎤 Enregistrer (stocké)' } })
  await $.session.start({ cwd: '/repo' } as never)
  expect(await label($)).toBe('🎤 Enregistrer (stocké)')
  expect(asked).toEqual([])
})

for (const [platform, tool] of [['macos', 'osascript'], ['windows', 'powershell.exe'], ['wsl', 'powershell.exe'], ['linux', 'xdotool']] as const) {
  test(`the keystroke on ${platform} goes through ${tool}`, async ($, on) => {
    const { runs } = world(on, { voice: { enabled: true, mode: 'tap' } }, platform)
    await $.session.start({ cwd: '/repo' } as never)
    const ui = await $.ui.mount({ ...BAND, props: PROPS })
    await ui.press({ key: 'voice-record' })
    await ui.unmount()
    expect(runs).toEqual([tool])
  })
}

test('on Linux without xdotool it falls back to wtype', async ($, on) => {
  const { runs } = world(on, { voice: { enabled: true, mode: 'tap' } }, 'linux', argv => (argv[0] === 'xdotool' ? 127 : 0))
  await $.session.start({ cwd: '/repo' } as never)
  const ui = await $.ui.mount({ ...BAND, props: PROPS })
  await ui.press({ key: 'voice-record' })
  await ui.unmount()
  expect(runs).toEqual(['xdotool', 'wtype'])
})
