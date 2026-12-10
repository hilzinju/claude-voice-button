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

- `auto` (default): follows Claude Code's own `language` setting.
- Any language name or code (`english`, `deutsch`, `français`, `japanese`, `es`, ...): always that language.

English and German are built in. Any other language is translated once by Claude (Haiku, a few hundred tokens on your account) the first time it is needed and then kept by the mod, so later sessions use the stored text. Until the translation is there, and if it fails, the button stays English.

The choice is saved in your Claude Code settings and stays until you change it in the plugin config menu.

## Platforms

Claude Code's voice input has no API a mod can call, so after `/voice tap` the mod presses Esc and Space for you through the operating system:

| Platform | Tool | Note |
| --- | --- | --- |
| macOS | `osascript` | The terminal app needs permission under System Settings → Privacy & Security → Accessibility. |
| Windows, WSL | `powershell.exe` (`SendKeys`) | Sends to the window in front, which is your terminal right after the click. |
| Linux, X11 | `xdotool` | Install it with your package manager. |
| Linux, Wayland | `wtype` | Used when `xdotool` is missing or fails. |

If no tool works, voice still turns on and a toast tells you which keys to press. The button only helps where Claude Code's own `/voice` works on your system.
Text already typed in the prompt is kept: the mod sets it aside so recording can start (Claude Code records only in an empty prompt) and puts it in front of the recorded text when it is sent. Typing again before anything is sent, or clicking `off`, puts it back in the prompt.

A recording started while Claude is still working on the last prompt is queued as a new prompt. The Esc the mod sends is meant for the band and never cancels the running turn.

## License

MIT
