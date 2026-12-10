import type { Register } from 'claude-code'

type Voice = { enabled: boolean; mode: string }
type Texts = typeof EN

const EN = {
  record: '🎤 Record',
  off: 'off',
  ready: 'Space stops and sends',
  voiceOff: 'Voice off',
  noKeys: 'Voice is on, but the keystroke could not be sent: press Esc, then Space',
  afterTurn: 'Voice turns on after this turn, then click again',
  failed: 'Could not turn on voice',
}

const DE: Texts = {
  record: '🎤 Aufnahme',
  off: 'aus',
  ready: 'Leertaste beendet und sendet',
  voiceOff: 'Voice aus',
  noKeys: 'Voice ist an, der Tastendruck ließ sich aber nicht senden: Esc, dann Leertaste drücken',
  afterTurn: 'Voice wird nach diesem Turn eingeschaltet, dann noch einmal klicken',
  failed: 'Voice ließ sich nicht einschalten',
}

let t: Texts = EN
// 'auto' follows Claude Code's own "language" setting; anything else names the language itself.
let option = 'auto'
let current = 'en'

const isEnglish = (lang: string) => lang === '' || /^(en|english)\b/i.test(lang)
const isGerman = (lang: string) => /^(de|german|deutsch)\b/i.test(lang)

/** Any other language is translated once by the model and kept in $.store. */
const translate = async ($: any, lang: string): Promise<Texts | undefined> => {
  const key = `texts:${lang.toLowerCase()}`
  const stored = await $.store.get(key).catch(() => undefined)
  if (stored && typeof stored === 'object') return { ...EN, ...stored }
  const reply = await $.model.complete({
    model: 'haiku',
    effort: 'low',
    timeoutMs: 15000,
    prompt:
      `Translate the values of this JSON object of UI strings into ${lang}. ` +
      `Keep the keys and the emoji, keep "Esc" and "Space" as key names a keyboard shows in that language. ` +
      `Answer with the JSON object only.\n\n${JSON.stringify(EN)}`,
  }).catch(() => undefined)
  if (!reply?.isAnswered) return undefined
  try {
    const parsed = JSON.parse(reply.text.slice(reply.text.indexOf('{'), reply.text.lastIndexOf('}') + 1))
    const texts = Object.fromEntries(Object.keys(EN).map(k => [k, typeof parsed[k] === 'string' ? parsed[k] : EN[k as keyof Texts]])) as Texts
    await $.store.set(key, texts)
    return texts
  } catch {
    return undefined
  }
}

const pick = async ($: any, claudeLanguage: unknown) => {
  const lang = (option === 'auto' ? String(claudeLanguage ?? '') : option).trim()
  if (lang === current) return
  current = lang
  if (isEnglish(lang)) t = EN
  else if (isGerman(lang)) t = DE
  else {
    t = EN // until the translation is there
    const texts = await translate($, lang)
    if (texts && current === lang) t = texts
  }
}

/**
 * Esc hands the keyboard back from the band to the prompt (the click gave it to the band);
 * Space there is voice:pushToTalk and starts recording in tap mode. Each entry is tried in order.
 */
const POWERSHELL = (exe: string) => [
  exe, '-NoProfile', '-NonInteractive', '-Command',
  "Add-Type -AssemblyName System.Windows.Forms; Start-Sleep -Milliseconds 200; [System.Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep -Milliseconds 150; [System.Windows.Forms.SendKeys]::SendWait(' ')",
]
const KEYS: Record<string, string[][]> = {
  macos: [[
    'osascript',
    '-e', 'delay 0.2',
    '-e', 'tell application "System Events" to key code 53',
    '-e', 'delay 0.15',
    '-e', 'tell application "System Events" to keystroke " "',
  ]],
  windows: [POWERSHELL('powershell.exe')],
  wsl: [POWERSHELL('powershell.exe')],
  linux: [
    ['xdotool', 'sleep', '0.2', 'key', 'Escape', 'sleep', '0.15', 'key', 'space'], // X11
    ['wtype', '-s', '200', '-k', 'Escape', '-s', '150', '-k', 'space'], // Wayland
  ],
}

let platform = 'unknown'

const settingsPath = async ($: any) => {
  const dir: string | undefined = await $.env.get('CLAUDE_CONFIG_DIR')
  if (dir) return `${dir}/settings.json`
  const home: string | undefined = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
  return `${home}/.claude/settings.json`
}

const readVoice = async ($: any): Promise<Voice> => {
  const text: string | null = await $.fs.read(await settingsPath($)).then((s: string) => s, () => null)
  try {
    const settings = JSON.parse(text ?? '{}')
    await pick($, settings.language)
    const voice = settings.voice ?? {}
    return { enabled: voice.enabled === true, mode: voice.mode === 'tap' ? 'tap' : 'hold' }
  } catch {
    await pick($, undefined)
    return { enabled: false, mode: 'hold' }
  }
}

let voice: Voice = { enabled: false, mode: 'hold' }
let isWorking = false

const refresh = async ($: any) => {
  voice = await readVoice($)
  $.ui.invalidate('ui.render')
}

/**
 * The Esc this mod sends is meant for the band. If it reaches the prompt instead (the band
 * no longer holds the keys), Claude Code would cancel the running turn and pull the prompt
 * just sent back into the box: the new recording would then replace it. Until this time
 * (Date.now() ms) such an Esc at the prompt is taken by the mod.
 */
let ownEscUntil = 0

/**
 * Voice only starts recording in an empty prompt box. A draft typed before the click is
 * kept here, the box emptied, and the draft put in front of the recorded prompt when it is
 * sent. Typing again or turning voice off puts it back in the box instead.
 */
let draft = ''

const join = (before: string, after: string) =>
  before === '' ? after : after === '' ? before : /\s$/.test(before) || /^\s/.test(after) ? before + after : `${before} ${after}`

const stashDraft = async ($: any) => {
  const box = await $.prompt.read().catch(() => undefined)
  if (!box?.text?.trim()) return
  const filled = await $.prompt.fill({ text: '' }).catch(() => undefined)
  if (filled?.isFilled) draft = join(draft, box.text)
}

const restoreDraft = async ($: any) => {
  if (!draft) return
  const text = draft
  draft = ''
  await $.prompt.fill({ text, mode: 'insert', cursor: text.length }).catch(() => undefined)
}

const sendKeys = async ($: any) => {
  await stashDraft($)
  ownEscUntil = Date.now() + 3000
  try {
    for (const argv of KEYS[platform] ?? []) {
      const run = await $.process.run(argv, { timeoutMs: 5000 }).catch(() => undefined)
      if (run?.exitCode === 0) return
    }
    $.ui.toast(t.noKeys)
  } finally {
    // The keys are out once the tool returned; a moment more for the terminal to read them.
    ownEscUntil = Math.min(ownEscUntil, Date.now() + 500)
  }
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
  await restoreDraft($)
  await refresh($)
}

export const register: Register = (on, options) => {
  option = String(options.language ?? 'auto').trim() || 'auto'
  current = ''

  on('session.start', async ($, e, next) => {
    platform = (await $.session.info().catch(() => undefined))?.platform ?? 'unknown'
    await refresh($)
    return next(e)
  })

  // Our own Esc at the prompt: taken, so a running turn goes on and a prompt just sent stays.
  on('ui.key', { component: 'Prompt', key: 'escape' }, ($, e, next) => {
    if (Date.now() > ownEscUntil) return next(e)
    ownEscUntil = 0
    return {}
  })
  // Our own Esc in the band hands the keys back to the prompt, as meant: nothing to take later.
  on('ui.key', { component: 'AbovePrompt', key: 'escape' }, ($, e, next) => {
    ownEscUntil = 0
    return next(e)
  })

  // The recorded prompt is sent: the draft typed before the click goes in front of it.
  on('prompt.submit', ($, e, next) => {
    if (!draft || e.command || e.isMeta || e.origin?.kind !== 'composer') return next(e)
    const text = e.text.startsWith(draft) ? e.text : join(draft, e.text)
    draft = ''
    return next({ ...e, text })
  })

  // Typing into the emptied box (no recording was sent): the draft comes back first.
  on('prompt.edit', async ($, e, next) => {
    if (!draft || e.text !== '' || !e.inputText.trim()) return next(e)
    const before = draft
    draft = ''
    const r = await next(e)
    const text = join(before, r.text)
    return { text, cursor: r.cursor + text.length - r.text.length }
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
          <Text dimColor>{`  ${isReady ? t.ready : t.voiceOff}  `}</Text>
          {voice.enabled ? <Button key="voice-off" plain dimColor label={t.off} onPress={() => turnOff($)} /> : null}
        </Box>
      </Box>
    )
  })
}
