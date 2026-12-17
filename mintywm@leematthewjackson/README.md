# MintyWM 2.0: Back to Basics

Automatic dwindle tiling for Cinnamon on X11. Version 2.0.3 is a cleanup of 2.0.2, with the same user-facing features and controls.

Copy this directory to `~/.local/share/cinnamon/extensions/`, log out and back in (or reboot) and enable MintyWM in Extensions. Upgrading? Disable the old extension and remove the retired status applet before copying the new files.

| Shortcut | Action |
|---|---|
| Super+T | Float or tile |
| Super+Shift+T | Toggle persistent floating rule |
| Super+Ctrl+T | Pause or resume tiling |
| Super+Alt+T | Toggle workspace tiling |
| Super+J | Change split direction |
| Super+Shift+R | Re-tile and recover the active workspace |
| Ctrl+Super+arrows | Directional focus |
| Ctrl+Super+Shift+arrows | Swap tiled windows |
| Ctrl+Super+/ | Live status and shortcut popup |

All shortcut bindings, gaps, borders and floating rules can be adjusted through extension settings. Native Cinnamon controls remain unchanged. No applet or notification queue is required.

Run `npm test` for layout and simulated integration tests. Real desktop testing is still required.
