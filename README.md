# MintyWM 2.0: Back to Basics

**Automatic dynamic tiling for Cinnamon.**

Open a window and it tiles. Close or minimise it and the other windows fill the space. Float a window when you need to move it freely. Cinnamon remains your desktop environment.

> **Beta software.** Version 2.0.3 is a maintenance cleanup of 2.0.2. It removes unused code and consolidates shortcut defaults, preserving the established shortcuts, styling, layout behaviour and settings. Save your work before trying it and report reproducible problems through [GitHub Issues](https://github.com/leematthewjackson/MintyWM/issues).

## Why Back to Basics?

MintyWM started as a way to bring automatic tiling to Cinnamon. Over time it accumulated controls and shortcuts for things the desktop could already do. I want a tiling extension, not another desktop environment to maintain.

I manage my general desktop shortcuts separately. MintyWM now owns only the shortcuts that directly support tiling and directional focus. It does not configure your native shortcuts or workspace count.

The status applet and its notifications are gone. Rather than waiting for a queue of messages, open the shortcut popup to see the current state of the extension.

The original dwindle layout engine, floating rules, gaps, focus and floating borders, split direction, mouse resizing, and per-workspace layouts remain. Simplification must not sacrifice the quality of the tiling experience.

## Installation

Target: Linux Mint and LMDE with Cinnamon on **X11**. Version 2.0 still needs real desktop testing; Wayland is not supported.

```bash
git clone https://github.com/leematthewjackson/MintyWM.git mintywm
cd mintywm
mkdir -p ~/.local/share/cinnamon/extensions
cp -r mintywm@leematthewjackson ~/.local/share/cinnamon/extensions/
```

Restart Cinnamon (Alt+F2, type `r`, Enter), then open **System Settings → Extensions** and enable MintyWM. Use its gear button to configure it.

### Upgrading from 1.x

1. Disable MintyWM in Extensions and remove the old MintyWM Status applet from the panel through Applets.
2. Update your clone with `git pull --ff-only`.
3. Copy the new extension folder over the existing one using the command above.
4. Log out and back in (or reboot), then enable MintyWM again. This clears older cached JavaScript modules during an upgrade.

The extension UUID and surviving settings IDs are unchanged, including gap sizes, colours, border thickness, corner radii, floating rules and the retained shortcut bindings. The Cinnamon settings system handles schema updates. Old pseudo-tile state is ignored. You can remove the obsolete applet files from `~/.local/share/cinnamon/applets/mintywm-status@leematthewjackson` after removing it from the panel.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Super+T | Float or tile the focused window |
| Super+Shift+T | Always float this application, or stop |
| Super+Ctrl+T | Pause or resume tiling globally |
| Super+Alt+T | Toggle tiling for the current workspace |
| Super+J | Change the focused tile’s split direction |
| Super+Shift+R | Re-tile and recover the active workspace |
| Ctrl+Super+arrows | Focus a window in that direction |
| Ctrl+Super+Shift+arrows | Swap with the tiled window in that direction |
| Ctrl+Super+/ | Open current status and shortcuts |

Change any of these in **Extensions → MintyWM → Keyboard**. The popup shows the active configured bindings (or marks unassigned/conflicting bindings). Escape or clicking outside closes it.

Native desktop shortcuts remain with Cinnamon. MintyWM does not assign workspace numbers, launch applications, close windows, or implement its own fullscreen or maximise commands. It checks for existing shortcut conflicts before registering its bindings; if a grab fails, choose a different binding in settings.

## How tiling works

- One dwindle tree per workspace and monitor. A new window splits the focused tile; existing splits and ratios remain stable.
- Drag a tiled window's edge to resize its neighbouring tiles.
- If a window cannot fit, it floats instead of becoming a tiny tile. It stays where you leave it until you explicitly tile it again.
- Use Super+T to float a window, then move, resize or snap it using Cinnamon. As in the original implementation, managed tiles release native maximisation or snap state so they can fit correctly; float the window or pause tiling to use those native controls. Fullscreen windows remain native and rejoin tiling when restored.
- Use Ctrl+Super+arrows to focus visible windows in a direction, including floating windows and windows on adjacent monitors.
- Use Ctrl+Super+Shift+arrows to swap two tiled windows within the current monitor and workspace. Native Super+Shift+arrow shortcuts are untouched.
- Special windows such as dialogs, menus and tooltips are excluded from tiling.

### Floating rules

Super+Shift+T toggles a persistent rule for the focused application's window class. Super+T affects just the current window and overrides its app rule for that window.

Edit **Floating apps** in settings to enable a rule, enter a class or optional title substring, or remove a rule. Matching is case-insensitive and `*` matches any text. Run `xprop WM_CLASS` and click a window to find its class.

### Status popup

Press **Ctrl+Super+/** to open the original dark, mint-accented shortcut popup and see whether tiling is active, paused globally or disabled for this workspace; the current workspace, tiled and floating counts, overflow count, focused-window state, persistent floating rule and the available shortcuts, organised into compact styled sections. The popup is centred and scrolls if its content exceeds available screen space. No desktop notifications are generated.

## Settings

| Setting | Default |
|---|---|
| Inner and outer gaps | 8 px |
| Minimum tile size | 200 × 120 px |
| Initial floating size | 60% |
| Floating windows on top | On |
| Focus / floating borders | On; mint / magenta, 2 px |
| Corner radius | Configurable, including each corner |
| Excluded workspaces | None |

All relevant settings, including the existing custom border and gap controls, remain adjustable. Enter workspace numbers or ranges under Tiling (for example `4, 9` or `7-9`) to disable auto-tiling there.

## Testing and troubleshooting

The pure JavaScript layout engine and simulated extension integration can be tested without Cinnamon:

```bash
cd mintywm@leematthewjackson
npm test
```

These tests do not replace testing the extension on real Cinnamon/X11. Before wider use, check opening/closing windows, minimising/restoring, moving between workspaces and monitors, window resize, floating and rules, native maximise/fullscreen, directional focus, status popup, and disabling/re-enabling the extension.

If the window arrangement is out of place, press **Super+Shift+R** to re-tile the active workspace. If a window doesn't tile, check the status popup and floating rules. In Looking Glass (Alt+F2, `lg`), run `global.mintywm.dump()` to inspect window eligibility. Review diagnostic output before sharing it.

To uninstall, disable the extension and remove its directory from `~/.local/share/cinnamon/extensions/`. Restart Cinnamon if necessary.

## Licence

GNU General Public License v3.0. See [LICENSE](LICENSE). This is a hobby project with no warranty.
