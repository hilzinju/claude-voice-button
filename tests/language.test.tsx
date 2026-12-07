import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'voice-button', surface: 'terminal', component: 'AbovePrompt' } as const

for (const [language, label] of [['en', '🎤 Record'], ['de', '🎤 Aufnahme']] as const) {
  test(`the button speaks ${language}`, { options: { language } }, async $ => {
    const ui = await $.ui.mount({ ...BAND, props: { isWorking: false, hasSurvey: false } as never })
    expect((await ui.find({ key: 'voice-record' }))?.props.label).toBe(label)
    await ui.unmount()
  })
}
