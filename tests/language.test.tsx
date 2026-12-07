import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'voice-button', surface: 'terminal', component: 'AbovePrompt' } as const
const PROPS = { isWorking: false, hasSurvey: false } as never

const label = async ($: any) => {
  const ui = await $.ui.mount({ ...BAND, props: PROPS })
  const text = (await ui.find({ key: 'voice-record' }))?.props.label
  await ui.unmount()
  return text
}

// Claude Code's own settings.json, as the mod reads it.
const settings = (on: any, json: object) => {
  on('env.get', () => ({ value: '/home/me' }) as never)
  on('fs.read', () => ({ value: JSON.stringify(json) }) as never)
  on('ui.invalidate', () => ({ value: undefined }) as never)
  on('session.start', () => ({ cwd: '/repo' }) as never)
}

for (const [language, expected] of [['en', '🎤 Record'], ['de', '🎤 Aufnahme']] as const) {
  test(`option ${language} wins over Claude Code's language`, { options: { language } }, async ($, on) => {
    settings(on, { language: language === 'de' ? 'english' : 'german' })
    await $.session.start({ cwd: '/repo' } as never)
    expect(await label($)).toBe(expected)
  })
}

for (const [claudeLanguage, expected] of [['german', '🎤 Aufnahme'], ['Deutsch', '🎤 Aufnahme'], ['japanese', '🎤 Record'], [undefined, '🎤 Record']] as const) {
  test(`auto follows Claude Code's language: ${claudeLanguage}`, { options: { language: 'auto' } }, async ($, on) => {
    settings(on, claudeLanguage ? { language: claudeLanguage } : {})
    await $.session.start({ cwd: '/repo' } as never)
    expect(await label($)).toBe(expected)
  })
}
