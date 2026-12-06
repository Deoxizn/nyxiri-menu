# Nyxiri menu

The main Omarchy menu (app launcher). Left-click the NYXIRI trigger on the bar to open it. Right-click opens a terminal.

## Security note

Menu definition files are code, not data. `action:` strings run as shell commands, and `when:` / `checked:` / `disabled:` guards are evaluated by a generated shell script, so anyone who can write a menu definition file gets code execution as your user. Only load menu files from sources you trust.

## Install

```sh
omarchy plugin add https://github.com/Deoxizn/nyxiri-menu.git --enable
hexciri-shell shell rescanPlugins
omarchy bar put pizza.dirty.nyxiri-menu
```

To go back to the stock menu:

```sh
omarchy plugin disable pizza.dirty.nyxiri-menu
omarchy plugin enable hexciri.menu
```

## Trigger icon

Change how the trigger looks in the Nyxiri bar settings window (Menu tab), or from the command line:

```sh
omarchy bar set pizza.dirty.nyxiri-menu iconMode image
omarchy bar set pizza.dirty.nyxiri-menu iconSource /home/me/Pictures/nyxiri.svg
omarchy bar set pizza.dirty.nyxiri-menu tint true
omarchy bar set pizza.dirty.nyxiri-menu glyph arch
```

| Setting | What it does | Default |
| --- | --- | --- |
| `iconMode` | `glyph`, `image`, or `wordmark` | `glyph` |
| `glyph` | `omarchy`, `arch`, or `custom` | `omarchy` |
| `customGlyph` | your own glyph, used when `glyph` is `custom` | empty |
| `iconFont` | font for a custom glyph | `omarchy` |
| `iconSource` | image or SVG file for image mode | empty |
| `wordmark` | text shown in wordmark mode | `Nyxiri` |
| `tint` | recolour an image to match the bar | `true` |
| `hoverOpen` | hover opens submenus for this trigger | `true` |

## Instant answers and bang searches

Type a question into the search line and the answer shows in a small card
just above the menu: `8 + 3`, `15% of 80`, `sqrt(2)`, `5 mi in km`,
`350f to c`, `1 gib to mb`, `days until christmas`, `in 3 weeks`,
`time in tokyo`, `3pm london in tokyo`, `#ff8800` (with rgb/hsl and a
swatch). Tab or Ctrl+Enter copies the answer and closes the menu; Enter
still opens the selected row. All answers are computed locally, no network.
The engine is `Answers.js`, a port of upstream Omarchy PR #21333.

Bang searches are checked before the answers. `!g query` searches Google,
`!b` Brave, `!ddg` DuckDuckGo, `!yt` YouTube, `!arch` Arch Wiki, plus
`!wiki`, `!gh`, `!aur`, `!man`, `!searxng`. The result opens in your
default browser, a new tab if it is already open, a new window if not.
Enter (or Tab) runs the bang and closes the menu. This replaces the
old Super+Shift+S web search: there is no separate web search prompt
anymore, the search line is the web search.

Add your own bangs in `~/.config/hexciri/search-bangs.json`:

```json
{
  "bangs": {
    "r": { "url": "https://www.reddit.com/search/?q=%s", "label": "Reddit" }
  }
}
```

A user bang overrides a built-in of the same name. The file is watched, so
edits apply without restarting the shell.

Plugins can add their own answers: declare an `answers` entry point in the
plugin manifest pointing at a QML object with `answer(query)` and
optionally `pending(query)`. Built-in answers come first, then enabled
providers in plugin-id order, first answer wins. See the upstream PR #21333
docs for the full contract; the shell side lives in the Hexciri repo
(`shell.answerProviderEntries`).

## Hover submenus

Submenus open when you rest the pointer on them for a moment. Turn it off in the Nyxiri bar settings window (Menu tab, **Hover opens submenus**).
