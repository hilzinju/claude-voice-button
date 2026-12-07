import type { Register } from 'claude-code'

type Voice = { enabled: boolean; mode: string }

const TEXT = {
  en: {
    record: '🎤 Record',
    off: 'off',
    ready: '  Space stops and sends  ',
    voiceOff: '  Voice off  ',
    noKeys: 'Voice is on, but sending keystrokes is not allowed (Accessibility): press Esc, then Space',
    afterTurn: 'Voice turns on after this turn, then click again',
    failed: 'Could not turn on voice',
  },
  de: {
    record: '🎤 Aufnahme',
    off: 'aus',
    ready: '  Leertaste beendet und sendet  ',
    voiceOff: '  Voice aus  ',
    noKeys: 'Voice ist an. Tastendruck senden nicht erlaubt (Bedienungshilfen): Esc, dann Leertaste drücken',
    afterTurn: 'Voice wird nach diesem Turn eingeschaltet, dann noch einmal klicken',
    failed: 'Voice ließ sich nicht einschalten',
  },
}

let t = TEXT.en
// 'en' or 'de' picks the language; 'auto' follows Claude Code's own "language" setting.
let language = 'auto'

const pick = (claudeLanguage: unknown) => {
  const lang = language === 'auto' ? String(claudeLanguage ?? '') : language
  t = /^(de|german|deutsch)/i.test(lang) ? TEXT.de : TEXT.en
}

// Esc hands the keyboard back from the band to the prompt (the click gave it to the band);
// Space there is voice:pushToTalk and starts recording in tap mode.
const KEYS = [
  'osascript',
  '-e', 'delay 0.2',
  '-e', 'tell application "System Events" to key code 53',
  '-e', 'delay 0.15',
  '-e', 'tell application "System Events" to keystroke " "',
]

const readVoice = async ($: any): Promise<Voice> => {
  const home: string | undefined = await $.env.get('HOME')
  const text: string | null = await $.fs.read(`${home}/.claude/settings.json`).then((s: string) => s, () => null)
  try {
    const settings = JSON.parse(text ?? '{}')
    pick(settings.language)
    const voice = settings.voice ?? {}
    return { enabled: voice.enabled === true, mode: voice.mode === 'tap' ? 'tap' : 'hold' }
  } catch {
    return { enabled: false, mode: 'hold' }
  }
}

let voice: Voice = { enabled: false, mode: 'hold' }
let isWorking = false

const refresh = async ($: any) => {
  voice = await readVoice($)
  $.ui.invalidate('ui.render')
}

const sendKeys = async ($: any) => {
  const run = await $.process.run(KEYS, { timeoutMs: 5000 }).catch(() => undefined)
  if (!run || run.exitCode !== 0) $.ui.toast(t.noKeys)
}

const record = async ($: any) => {
  await refresh($)
  if (voice.enabled && voice.mode === 'tap') return sendKeys($)

  const turnOn = $.command.run({ command: 'voice', args: 'tap' })
  if (isWorking) {
    // /voice runs only once the session is idle; the click does not wait that long.
    void turnOn.then(() => refresh($), () => undefined)
    $.ui.toast(t.afterTurn)
    return
  }
  const answer = await turnOn.catch(() => undefined)
  await refresh($)
  if (!voice.enabled) {
    $.ui.toast(answer?.text ?? t.failed)
    return
  }
  return sendKeys($)
}

const turnOff = async ($: any) => {
  await $.command.run({ command: 'voice', args: 'off' }).catch(() => undefined)
  await refresh($)
}

export const register: Register = (on, options) => {
  language = String(options.language ?? 'auto')
  pick(undefined)

  on('session.start', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    isWorking = e.props.isWorking
    if (e.props.hasSurvey) return next(e)
    const below = await next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const isReady = voice.enabled && voice.mode === 'tap'
    return (
      <Box flexDirection="column">
        {below}
        <Box>
          <Button key="voice-record" plain label={t.record} onPress={() => record($)} />
          <Text dimColor>{isReady ? t.ready : t.voiceOff}</Text>
          {voice.enabled ? <Button key="voice-off" plain dimColor label={t.off} onPress={() => turnOff($)} /> : null}
        </Box>
      </Box>
    )
  })
}
