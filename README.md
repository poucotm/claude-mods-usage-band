# usage-band

A Claude Code mod that shows your plan usage, context fill, current model and a working/idle indicator next to the prompt — and pops a Windows notification when an answer finishes while you're looking at another app.

![usage-band under the prompt](images/position-below.png)

## What it shows

| Item | Example | Color |
| --- | --- | --- |
| **Usage** | `Usage 11%` | Green; orange at 80% or more; red at 90% or more |
| **Context** | `Context 45.5k/1m (5%)` — tokens used / context window (percent) | Blue |
| **Cache** | `Cache 42m` — estimated minutes the prompt cache has left; `Cache 0m` once it has lapsed (can be turned off, see [Options](#options)) | Green; orange at 20 minutes or less; red at 5 or less, and at `0m` once lapsed |
| **Model** | `Sonnet 5.5` (from `claude-sonnet-5-5`) | Orange |
| **Effort** | `[🡑]` high and above, `[-]` medium, `[🡓]` low — the level saved by `/effort` | Red (xhigh, max), orange (high), green (medium), blue (low) |
| **Status mark** | `✽` | While Claude is working or answering, Claude Code's own star spinner (`· ✢ * ✶ ✻ ✽`) turns in Claude Code's orange; a steady green `✽` when done |
| **Path** | `╰── D:\Develope\Claude\MODs\Mods-Usage ──╮` — the folder the session runs in, at the other end of the line (can be turned off, see [Options](#options)) | Teal |

The examples are in the `long` form. The default `short` form leaves out the `Context` and `Cache` labels (see [Options](#options)).

**Usage source**

- **Pro / subscription:** the weekly (`seven_day`) limit.
- **Enterprise:** the `spend_limit` figure.
- If neither is reported, the mod falls back to the monthly credit figure from the usage API (see [How it works](#how-it-works)).
- When no figure is available at all (for example, API-key use), the Usage part is hidden.

## Requirements

- **Claude Code with mod support** (function hooks). This mod was built on Claude Code 2.1.301; the one-line marketplace install needs 2.1.275 or later.
- **Windows** for the completion notification and the Windows installer. The band itself works anywhere; on other systems the notification step simply does nothing.

## Install

Use **only one** install method below — with two, the band appears twice.

### From the marketplace (recommended)

Type this at the Claude Code prompt:

```
/plugin install usage-band --marketplace poucotm/claude-mods-usage-band
```

Answer `y` to add the marketplace, then pick a scope (**user** installs it for all your projects). The band appears in that session right away. Works on any OS.

### With the Windows installer

1. Download `install-usage-band.zip` from the [latest release](https://github.com/poucotm/claude-mods-usage-band/releases/latest) (or `install-usage-band.cmd`, `install-usage-band.ps1` and `claude.ico` from this repository) and **extract all** files into one folder.
   Don't run the `.cmd` from inside the zip viewer — the `.ps1` and `claude.ico` must be next to it.
2. Double-click `install-usage-band.cmd`.
   If Windows shows "Windows protected your PC", choose **More info → Run anyway**.
3. Restart Claude Code.

The installer:

- writes the mod to `%USERPROFILE%\.claude\mods\usage-band\`;
- converts `claude.ico` into the notification logo `claude.png` in that folder (skipped, with a warning, if the icon is missing);
- adds that folder to `env.CLAUDE_CODE_PLUGIN_DIRS` in `%USERPROFILE%\.claude\settings.json`, appending with `;` if other folders are already listed;
- backs up an existing `settings.json` to `settings.json.bak-<timestamp>` first and keeps all your other settings;
- stops without changing anything if `settings.json` isn't valid JSON (for example, a trailing comma);
- adds the [Quick /btw key](#quick-btw-key) (ctrl+;) to VS Code's `keybindings.json`, backing it up first. It leaves the file alone when VS Code isn't installed, when ctrl+; is already bound, or when the file can't be read (then it prints the entry to add by hand).

Running it again updates the mod files and won't add the path twice.

### Manual install

Copy the `usage-band` folder anywhere, then add its absolute path to `~/.claude/settings.json`:

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "C:\\Users\\you\\.claude\\mods\\usage-band"
  }
}
```

Use your platform's path-list separator (`;` on Windows, `:` elsewhere) to list several folders.

## Options

Open `/config` in Claude Code to set:

- **Band position**

  | Value | Where the band appears |
  | --- | --- |
  | `left` | Above the prompt, left-aligned |
  | `right` | Above the prompt, right-aligned |
  | `below` (default) | On the footer line under the prompt, at the right edge |

- **Show path** (on by default): the session's folder path, shown on the other side of the same line as the band. Turn it off to show the band alone.

- **Show cache** (on by default): the prompt cache's minutes left. Turn it off to leave it out.

- **Band form**

  | Value | Band |
  | --- | --- |
  | `short` (default) | `Usage 19% 221.1k/1m (22%) 60m Opus 5.5 [-] ✽` — without the Context and Cache labels |
  | `long` | `Usage 19% Context 221.1k/1m (22%) Cache 60m Opus 5.5 [-] ✽` |

- **Notifications** (on by default): the Windows [completion notification](#completion-notification). Turn it off to never show it; the band is unaffected.

- **Guard outside paths** (off by default): ask before a tool touches files outside the project, see [Path guard](#path-guard).

**`below`** (default) — the band sits on the footer line under the prompt, at the right edge, with the folder path at the left end of the same line, so it doesn't crowd the area above the input:

![Band position: below](images/position-below.png)

**`right`** — the band sits directly above the prompt box, at the right edge, with the path at the left end:

![Band position: right](images/position-right.png)

The settings are stored in `settings.json` under `pluginConfigs`. Changing them in `/config` reloads the mod right away.

## Completion notification

Start a long task, switch to your browser or another app, and get a Windows notification the moment Claude finishes or needs your answer, so you don't have to keep checking back. It can be turned off in [Options](#options).

![Completion notification](images/notification.png)

- **Header:** a small logo and `Claude Code Notification`, the name of the notifying app.
- **Logo:** the Claude logo on the left.
- **First line:** `Claude Code`.
- **Second line:** what happened, with the project folder so you can tell sessions apart:
  - `Answer Complete (<project folder>)` when an answer finishes;
  - `Interrupted (<project folder>)`, with the logo in red, when a turn was interrupted (Esc, Ctrl+C) instead of finishing;
  - `Waiting for your answer (<project folder>)` when Claude asks for permission (Yes/No) or asks you a question.

When either happens, the mod checks which window is in front:

- If it's the **VS Code window of this project** (its title contains the project folder name), or a **Windows Terminal** / **PowerShell / console** window, nothing happens — you're assumed to be watching.
- Otherwise, including another VS Code window, the notification above is shown.

`Interrupted` skips this check and is always shown, whatever window is in front, so an interrupt in a session you aren't looking at doesn't go unnoticed (it also appears when you press Esc yourself).

**Click the notification to jump back.** The mod remembers the window you typed your last prompt in (VS Code, Windows Terminal or PowerShell) and brings it to the front when you click. This works from the first prompt you send in a session.

Subagents finishing their own work don't trigger it; only the main conversation does. A permission prompt and a question that arrive together raise a single notification.

The toast is sent as an app named **Claude Code Notification**, registered for the current user under `HKCU\Software\Classes\AppUserModelId\ClaudeCode.Usage-Band` (created on the first notification). It uses the Windows default notification sound (Control Panel → Sound → *Notification*). The small app icon in the toast's header is drawn by Windows in its own color; the logo in the body keeps its original colors. Clicking runs `focus.vbs` through the `usageband-focus:` link registered under `HKCU\Software\Classes\usageband-focus`; it starts PowerShell with no window, so nothing flashes on screen.

**Limitations**

- VS Code windows are told apart by their title. Another VS Code window with a folder of the same name, or a `window.title` setting that leaves the folder name out, isn't distinguished.
- Terminal windows are checked per program: while any Windows Terminal or PowerShell window is in front, no notification is shown (except `Interrupted`).
- If notifications for Claude Code Notification are turned off in Windows Settings, or Do Not Disturb is on, you won't see the toast.

## Path guard

Turn on **Guard outside paths** in `/config` to keep Claude inside the project. When a tool call reaches a file outside it, the call waits and asks:

- **Allow once**: the call goes ahead.
- **Allow for this session**: the call goes ahead, and that folder isn't asked about again until the session ends or `/reload-plugins`.
- **Always allow (add to CLAUDE.md)**: the call goes ahead, and that folder is added to the project's `CLAUDE.md` under `Allowed External Directories` (the section, or the file, is created when missing), so it isn't asked about again in any session.
- **Refuse**, or closing the question: the call doesn't run, and Claude is told you refused.

The question is in English, or in Korean when Claude Code's `language` setting is Korean.

What counts as inside:

- the session's project folder (where it started, or where `/cd` took it);
- the folders listed in that folder's `CLAUDE.md`, under a heading `Allowed External Directories` (any number of `#`; its Korean form is accepted too), one per line in backticks. Each folder includes everything beneath it:

  ```markdown
  # Allowed External Directories
  - `~/.claude/plugins`
  - `D:\zTemp`
  - `../shared`
  ```

  `~`, `$HOME` and `%USERPROFILE%` expand to your home folder, relative paths are taken from the project folder, and on Windows case doesn't matter. The list is read on every call, so an edit applies at once. Only the project folder's own `CLAUDE.md` is read.
- Claude Code's own folder for the project, `~/.claude/projects/<the project path with every character but letters and digits as '-'>` (memory, transcripts; under `CLAUDE_CONFIG_DIR` when that is set);
- your temp folders, `%TEMP%` and `~/AppData/Local/Temp`;
- on Windows, Git's own folder (where Git Bash's `/usr`, `/etc` and `/dev` are), from `CLAUDE_CODE_GIT_BASH_PATH` or `%ProgramFiles%/Git`;
- the folders you allowed for this session.

Checked tools: `Read`, `Edit`, `Write`, `Glob`, `Grep` and `NotebookEdit` by their path, and `Bash` and `PowerShell` by the path-like words in the command (absolute paths, `~`, `..`, following `cd`; operators such as `/` and `/=` and Windows switches such as `/c` or `/MIR` are not paths, and a network path needs a server and a share, so an escape such as `\\x1b[0` isn't one). A shell path is asked about only when its folder exists, and in `Bash` a Git Bash path is checked where it really is: `/tmp/x` in the temp folder, `/etc/x` or `/usr/x` in Git's folder. Reading a shell command this way is a best guess, so turn on Claude Code's sandboxing if you need a hard boundary.

The guard only asks or refuses. Whatever you allow still goes through Claude Code's normal permission check, with one exception: reads (`Read`, `Glob`, `Grep`) in a listed or allowed folder skip Claude Code's own prompt for reading outside the project, unless a settings rule asks for them. An edit to `CLAUDE.md` that changes the list is asked about too, so the list can't be widened silently. If the guard itself fails, the call is refused.

## Quick /btw key

Whenever the prompt receives the text `§btw§`, the mod replaces everything in the prompt with `/btw `, ready for a side question. Map a key to type that text. The Windows installer adds ctrl+; for the VS Code terminal. Otherwise, add this to VS Code's `keybindings.json` (Command Palette → *Preferences: Open Keyboard Shortcuts (JSON)*):

```json
{
  "key": "ctrl+;",
  "command": "workbench.action.terminal.sendSequence",
  "args": { "text": "§btw§" },
  "when": "terminalFocus"
}
```

## Update

- **Marketplace:** `claude plugin update usage-band@poucotm-mods`, then restart Claude Code.
- **Windows installer:** download the latest release and run `install-usage-band.cmd` again.

## Uninstall

**Marketplace:**

```
claude plugin uninstall usage-band@poucotm-mods
```

Two Windows registrations stay behind: the notification app (`HKCU\Software\Classes\AppUserModelId\ClaudeCode.Usage-Band`) and the click handler (`HKCU\Software\Classes\usageband-focus`). Delete those keys if you want them gone.

**Windows installer:**

```
install-usage-band.cmd -Uninstall
```

This deletes `%USERPROFILE%\.claude\mods\usage-band\`, removes the Claude Code Notification app and click-handler registrations and the ctrl+; entry it added to VS Code, and removes only that path from `CLAUDE_CODE_PLUGIN_DIRS`, backing up `settings.json` first. Restart Claude Code afterwards.

## How it works

- **Usage and context** come from figures Claude Code already receives with each API response (`session.measure`, `$.session.usage()`), so they update as answers arrive. After a compaction (`/compact` or automatic), the context shows the compacted size at once.
- **Between answers, and during long ones**, usage is also read from `https://api.anthropic.com/api/oauth/usage` with the session's own credential, on the same schedule as the Claude desktop app: every 5 minutes while an answer runs or within 30 minutes of your last prompt, every 15 minutes after that (and once when the session starts). Errors back off from 30 seconds to 10 minutes. The same request serves every plan: the weekly window (`seven_day`) for subscriptions, the monthly spend (`spend.percent`) for enterprise plans, and the extra-usage credits (`extra_usage`, used ÷ limit as the desktop app computes it) as the fallback. This endpoint isn't part of the documented mod API, so the figure may differ slightly from your account page.
- **Cache** is an estimate: Claude Code doesn't report when the prompt cache lapses, so the mod counts down 1 hour from the last main-conversation request (the start and end of each answer). A `/model` change or a compaction marks it lapsed, since the next request writes the cache anew. It may lapse sooner than shown: Claude Code can switch to a 5-minute cache, for example on extra usage past your plan's limits. Requests outside the main conversation (`/btw`, subagents) aren't counted. Each session's estimate is kept in the mod's own store (the 20 most recent sessions), so a resumed session or a `/reload-plugins` shows the time left at once; a session last used with an older version shows it from its next answer on.
- **Model** is read from `$.session.model()` each time the band is drawn, so `/model` changes show immediately.
- **The status mark** follows `turn.start` / `turn.complete` of the main conversation; subagents don't affect it.

## Files

```
install-usage-band.cmd        double-click launcher (runs the .ps1 with ExecutionPolicy Bypass)
install-usage-band.ps1        installer; contains all mod code files
claude.ico                    source of the notification logo (converted to claude.png on install)
usage-band/
  claude.png                  notification logo
  claude-red.png              red logo for the Interrupted notification (made from claude.png on first use)
  focus.vbs, focus.ps1        bring Claude Code's window to the front when a notification is clicked
  .claude-plugin/plugin.json  manifest and the /config options
  hooks/hooks.json            points to the hooks module
  hooks/register.tsx          hooks: band drawing, status spinner, notification
  hooks/format.ts             number, color and model-name formatting
  hooks/guard.ts              path guard: which paths a tool call touches, and whether they're allowed
  types/index.d.ts            state type contract
```

## Development

```
claude plugin validate usage-band
```

`install-usage-band.ps1` embeds copies of the mod files. After changing anything under `usage-band/`, regenerate the installer so it ships the new version:

```
python tools/gen_installer.py usage-band install-usage-band.ps1
```
