# voice-button

A [Claude Code](https://claude.com/claude-code) mod that puts a `🎤 Record` button in the band above the prompt.
One click turns on voice input in tap mode (`/voice tap`) and starts recording. Space stops and sends. `off` runs `/voice off`.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install voice-button --marketplace hilzinju/claude-voice-button
```

From a shell:

```bash
claude plugin install voice-button --marketplace hilzinju/claude-voice-button
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `hilzinju/claude-voice-button`, then Add plugin.

## Language

The install asks for the option `language`:

- `auto` (default): follows Claude Code's own `language` setting. German (`german`, `deutsch`, `de`) gives German labels, anything else English.
- `en`: always English.
- `de`: always German (Deutsch).

The choice is saved in your Claude Code settings and stays until you change it in the plugin config menu.

## Requirements

- macOS. The mod sends Esc and Space to the terminal via `osascript`.
- Your terminal app needs permission under System Settings → Privacy & Security → Accessibility.
  Without it, voice still turns on and a toast tells you which keys to press.
- Recording only starts while the prompt is empty.

## License

MIT
