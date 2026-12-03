# QA: update screen, «Hay una versión nueva» notice and «Versión» dialog

Verifies, through the interface only and through what the browser exposes of the PWA, how a new version of the app reaches a device that already has it installed:

- when the update screen appears (on opening and when coming back from the background, with a connection, with an installed version and with nothing open) and when it does not (offline, the first time on a device, something open);
- what the update screen shows, from top to bottom, and that its button is always in view, also with the "Sin conexión" strip, on the phone and on wide screens;
- the progress (one bar and one percentage for the whole download, fonts and set included) and the size of the download;
- how it ends: the app restarts by itself when the download finishes on the screen; «Continuar sin actualizar» enters with the version already installed and the download goes on in the background; the screen has no cap of 10 s;
- when the loading screen waits for the answer to «is there a new version?» and when it gives up;
- the failure of the download and its resumption;
- the notice «Hay una versión nueva» with **Actualizar**: only with the download complete, its place alone and stacked above the undo notice, that it does not cover the last row or entry, that it stays until **Actualizar** or the restart, over the panel and on the sign-in screen, and offline;
- the **Versión** item of the **⋮** menu and its dialog;
- the number and the date of a version, and what the build writes in `_app/version.json`;
- the fonts and the emoji set inside the single progress.

What the rules of the pure cases decide, with all their values, is in `features/version-label.feature`, `features/update-download.feature`, `features/update-screen-appears.feature`, `features/update-loading-wait.feature`, `features/update-outcome.feature` and `features/update-notice.feature`. Here, the rest: what is seen, the real service worker, the restart, the connection and the stacking of the notices.

Covers spec §2 (Includes), §5.4 (the notice and the update screen), §6 (Offline and no external services, Scope, New version), §6.1 (Menu and minimal mode, **+** button), §6.2 (Over the panel, Reloading or closing the app), §6.3 (last entry), §6.6 (Loading screen), §6.8 (Update screen and version information), §7 (Connection notice, Font and emoji) and §8 (Frontend).

Out of scope: that the system takes a few openings to apply a new service worker (§6, **New version**) and how long a real network takes; the real installation on a phone; the look of the icon and of the colors (it is verified that they follow the theme).

## Environment

- Firebase Emulator Suite (Auth + Firestore) with clean data at the start of each flow; session started with the account `qa@example.com` of the Auth Emulator (Flow 1 of `qa/recurring-relative.md`), except where the sign-in screen is requested.
- Production build served by the version server of `e2e/versions-support.ts` (two builds on the same origin: **old** and **new**; changing which one the server serves **publishes** the other). Both carry the `_app/version.json` that the build writes (Flow 9), with different `version` and `number`, and the sizes of their files. The new build can also be made to **change the emoji set**, to **change the fonts** or to **change neither** (its files are the same as the old build's).
- **Installed app**: the old build is served, the service worker is active and controls the page (`navigator.serviceWorker.controller`), and the fonts and the set are stored. It is the only wait that looks inside; what is verified afterwards is seen in the interface.
- **Hold, cut and release a file**: the version server holds a file of the new build without a response, cuts the connection of the request with a network error or releases it. It must reach the service worker's requests (`page.route` does not see them). **Hold the new version** is holding all the files of the new build but one, so the progress stops at a percentage QA can compute from the sizes in its `_app/version.json`.
- **Delay the answer**: the version server holds the request for `_app/version.json` for a number of seconds of the simulated clock, or does not answer it.
- **Come back from the background**: `document.visibilityState` goes to `hidden` and then to `visible` with the `visibilitychange` event (as in `qa/bundled-font.md`, Flow 9). The app comes back as it was, without reloading.
- Simulated browser clock (`page.clock`) installed **before** opening the app, in the `America/Argentina/Buenos_Aires` zone; opening includes advancing it until the loading screen is gone, except in the steps that measure that time (`qa/bundled-font.md`, Flow 9). **Screen time**: the seconds count from when the app starts, measured with `page.clock.runFor`.
- **Phone**: 390x844 px with touch emulation. **Wide**: 1280x800 px. **Light theme** and **Dark theme**: `page.emulateMedia({ colorScheme })`. **Reduced motion**: `page.emulateMedia({ reducedMotion: 'reduce' })`. **Offline**: `browserContext.setOffline(true)`.
- Create a task: tap **+**, type the title, save. Open the menu: tap **Menú**.
- **Not covered**: an element is not covered when `document.elementFromPoint` at its four corners (moved a fifth of its size inward: a round or rounded corner does not answer at the very corner) and at its center returns the element or one of its descendants.

**Navigation.** There is no navigation bar (`qa/navigation.md`): to go to **Historial**, open the **Menú** (**⋮**) of **Pendientes** and tap the item **Historial**; to go back to **Pendientes**, tap **Volver** in the header of the **Historial**.

## Observable contract

- **Update screen**: it covers the whole app. From top to bottom: the app icon, the status line (the text of **Status** below), the bar (an element with role `progressbar`, with `aria-valuenow` equal to the percentage and the percentage written beside it as «45 %»), the size of the download («1,4 MB» or «512 KB»), the current version and the latest version (each as «Versión 412 · 24 de noviembre de 2026 · 11:20», the current one first) and a button with the exact text «Continuar sin actualizar». It has no other button and does not close by tapping outside the button.
- **Status**: the same texts on the update screen and in the dialog: «Al día», «Descargando 45 %», «Lista: tocá Actualizar», «Sin conexión: no se pudo consultar».
- **Version notice**: an element with role `status` with the exact text «Hay una versión nueva» and a single button, «Actualizar». It has no other control: no close button and no timeout. It sits beside the **+** button (the same horizontal place and width as the undo notice, which has role `status` too), never covering it.
- **«Versión» item**: an element with role `menuitem` and accessible name «Versión» in the menu of the **Menú** button, the sixth and last item, with no check mark and never disabled.
- **«Versión» dialog**: an element with role `dialog` and accessible name «Versión». Lines «Actual: », «Última: », «Estado: » and, while there is a download pending or done, «Tamaño: ». Buttons **Cerrar** (always) and **Actualizar** (only with «Lista: tocá Actualizar»).
- **Something open**: the edit panel (with or without unsaved changes, and the emoji picker, the **Borrar tarea** confirmation and the notices of **Unsaved changes** over it), the **Reprogramar vencidas** preview, the «Versión» dialog and the **Borrar** confirmation of the **Historial**. The open menu and the notices do not count.
- **Restart**: the page reloads by itself (a new `navigation` of the document), the loading screen appears and the page is controlled by the new service worker; the build served is the new one.
- **Strip**: the "Sin conexión" strip of `qa/pwa-offline.md`, Flow 8.

## Flow 1: the update screen appears

Precondition: **Installed app** on the old build, one task `Regar` created, **Phone**.

1. Publish the new build with **Hold the new version** at 45 % of its size. Open the app (reload): the loading screen appears and, when the answer says there is a new version, it becomes the update screen. Verify the **Update screen** contract: the status «Descargando 45 %», the bar at 45, the size (the sum of the files of the new build that the device does not store, computed from `_app/version.json`), the current version and the latest version with their number and date.
2. The update screen does not go away by itself: advance the clock 60 seconds (more than the cap of 10 s of the loading screen): it is still there and the percentage did not change (the download is held).
3. Release the held file: the percentage goes up evenly to 100 % (the bar never goes back) and, on reaching it, the app restarts (Flow 3).
4. Repeat 1 with the app already open and coming back from the background (with nothing open): the app is seen at once as it was, and then the update screen appears over it; there is no loading screen in between.
5. Repeat 4 with the menu open: the update screen covers it. Repeat 4 with the undo notice open (complete `Regar` just before, clock at `2026-07-15T08:00:00`): the update screen appears over it; at `08:00:03` tap «Continuar sin actualizar»: the notice is still there, and at `08:00:05` it is gone (its 5 seconds were not stopped).
6. With the update screen open and the undo notice already closed, repeat 5 but let the app restart instead of tapping the button: the notice is gone; `Regar` keeps its completion and the **Historial** shows it (it can be deleted from there).
7. Repeat 1 on **Wide**: the same elements, in the same order.

## Flow 2: «Continuar sin actualizar» and the notice

Precondition: **Installed app** on the old build, `Regar` created, **Phone**, new build published with **Hold the new version** at 45 %.

1. Open the app: the update screen shows «Descargando 45 %». Tap «Continuar sin actualizar»: the app enters with the old version (`Regar` is in the list). The version is the old one: the **Versión** dialog (Flow 7) shows «Descargando 45 %». No notice «Hay una versión nueva» is in view.
2. Advance the clock: while the download is held, no notice appears at any moment.
3. Release the held file: when the download is complete, the notice «Hay una versión nueva» appears, with a single button **Actualizar**, at the bottom edge, beside the **+** button.
4. Navigate to the **Historial** (menu, **Historial**) and back with **Volver**; open the panel of `Regar`: the notice is still there on each screen (Flow 8 for its place over the panel). There is no way to close it: no other button, no timeout (advance the clock 10 minutes), nothing closes it by tapping outside it.
5. Tap **Actualizar**: the app restarts (**Restart**) in the new version without another wait on the update screen, and the notice is gone. `Regar` is still in the list and the session is intact.
6. Repeat 1 and 2 coming back from the background instead of opening: after «Continuar sin actualizar» the app is as it was (same screen, same scroll), without a loading screen.
7. After «Continuar sin actualizar» nothing is remembered on the device: tap it, then come back from the background again with the download still held: the update screen appears again. In the Firestore Emulator no document with version data exists.
8. On opening, when the answer arrives after the loading screen already entered (**Delay the answer** 12 s, with the data ready), no update screen appears when the answer arrives, and when the download is complete the notice appears, as after «Continuar sin actualizar».

## Flow 3: the download finishes on the screen

Precondition: as in Flow 1.

1. With the update screen open, release the held file: the bar reaches «100 %» and the app restarts by itself, without asking and without any button being tapped.
2. The restart is a start like any other: the loading screen appears (**Restart**) and then the app, in the new build. The update screen does not appear again, no notice is shown and the **Versión** dialog shows «Al día» with the new version in «Actual: » and «Última: » and no «Tamaño: ».
3. Open the app again and come back from the background: nothing appears.
4. With the new build that changes the emoji set (and the fonts): the restart does not wait for the fonts or for the set again: the loading screen goes away at 0.5 s with Atkinson and Noto (`qa/bundled-font.md`, Flow 9).
5. Download already done: with another window of the same app open on the old version on the computer, after the first window installed the new one, the second is not reloaded by itself while it is in view. Coming back from the background with nothing open, its update screen appears and restarts it at once, with no percentage left to wait for.

## Flow 4: something open

Precondition: **Installed app** on the old build, `Regar` created, **Phone**, new build published with **Hold the new version** at 45 %.

1. Open the panel of `Regar` (**Tarea** tab) and write something in the note (unsaved changes). Come back from the background: the update screen does not appear; the panel and what was written are intact.
2. Release the held file: when the download is complete, the notice «Hay una versión nueva» appears over the panel (Flow 8), and the update screen still does not appear.
3. Close the panel (discarding the changes): the update screen does not appear because it was closed; it does not appear until the next opening or return from the background. The notice is there with **Actualizar**.
4. Repeat 1 and 2 (re-publishing the held build) with, in turn, each of the rest of **Something open**: the emoji picker open over the panel; the **Borrar tarea** confirmation; the notice of **Unsaved changes** (back with changes); the **Reprogramar vencidas** preview (with an overdue recurring task); the «Versión» dialog; the **Borrar** confirmation of an entry of the **Historial**. In every case the update screen does not appear and closing it does not bring the screen.
5. Repeat with only the **Menú** open: the update screen appears and covers the menu. Repeat with the notice of «Tareas reprogramadas» open: it appears too.
6. After closing what was open, come back from the background again: now the update screen appears if the download is still going on, or restarts the app at once if it is complete.
7. Open the app with the panel open (reload): the panel is not reopened (§6.2), so the update screen appears on opening (Flow 1).

## Flow 5: the download fails and resumes

Precondition: as in Flow 1, update screen open at «Descargando 45 %».

1. **Offline** (`setOffline(true)`): the "Sin conexión" strip appears on the update screen. The bar stays at 45 % and the status is still «Descargando 45 %». «Continuar sin actualizar» is enabled.
2. Go back online: the strip disappears and the download resumes by itself from what was already stored: the percentage goes up from 45 %, never starting again from 0.
3. Cut one file of the new build with **Network failure on a file** instead of going offline: the bar stays at the percentage it reached with «Descargando N %» and, when the failure is removed, it resumes by itself.
4. With the connection down, tap «Continuar sin actualizar»: the app opens (offline) with the old version and the strip; the notice does not appear because the download is not complete; the **Versión** dialog shows «Descargando 45 %».
5. A new build that changes the emoji set, with a failure on the set: the bar stays at the percentage it reached (the set counts for the progress) and the screen does not end by itself; the button works; once the failure is removed, the download completes and the app restarts (`qa/bundled-font.md`, Flow 8).

## Flow 6: opening and the answer to «is there a new version?»

Precondition: **Installed app** on the old build; the new build published, not held.

1. **Delay the answer** 3 s: the loading screen stays open until 3 s (not before) and then becomes the update screen, even if the data and the fonts were ready earlier. With the answer immediate and everything ready, it still lasts at least 0.5 s.
2. **Delay the answer** more than 10 s: the loading screen goes away at 10 s and the app enters; when the answer arrives, the update screen does not appear: the download goes on in the background and the notice appears when it is complete (Flow 2, step 8).
3. With no new version published, **Delay the answer** 3 s: the loading screen goes away at 3 s and no update screen appears.
4. **Offline**, with the fonts stored: the loading screen goes away at 0.5 s, without waiting for the answer, and no update screen appears. Going **Offline** at 2 s with the screen open and the answer delayed: it goes away at that moment, not at 10 s.
5. Without a session: with the new build published, the update screen appears before the sign-in screen (the wait of the answer applies too). Tap «Continuar sin actualizar»: the sign-in screen, which did not change. Sign in: no loading screen and no update screen appear; the notice appears when the download is complete (Flow 8).
6. First time on a device (a new browser context, nothing stored): the app opens directly, with the loading screen as always, no update screen, even though the build served is the latest; the app installs in the background.
7. «Continuar sin actualizar» during an opening with the data delayed 4 s: the app does not enter before the data arrive (the screen keeps waiting like the loading screen, without the button and without the progress); with the data delayed beyond 10 s, tapping it at 15 s enters at once.
8. The update screen does not appear a second time on the same opening: after «Continuar sin actualizar» the app enters and stays.

## Flow 7: the «Versión» dialog

Precondition: **Installed app** on the old build, `Regar` created, **Phone**.

1. Tap **Menú**: six items, in this order: **Historial**, **Modo mínimo**, **Completadas**, **Pausadas**, **Reprogramar vencidas**, **Versión**. **Versión** has no check mark and is enabled; turn **Modo mínimo** on and open the menu again: it is still enabled.
2. Tap **Versión**: the menu closes and the dialog opens with «Actual: » (the number and the date of the old build, as in **Update screen**), «Última: » (the same version), «Estado: Al día» and no «Tamaño: ». Only **Cerrar** is offered.
3. Tap **Cerrar**: the dialog closes. Open it again and tap **Back**: the dialog closes and **Pendientes** is still shown (it does not go to another screen).
4. With the dialog open, publish the new build: the dialog does not change by itself (it does not ask): it keeps «Al día». Close it and come back from the background: the answer arrives (the update screen appears if nothing is open). Tap «Continuar sin actualizar» and open the dialog: «Última: » is the new version, «Estado: Descargando 45 %» and «Tamaño: » with the size.
5. With the dialog open, release the held file: the percentage and the status follow the download; at «Lista: tocá Actualizar» an **Actualizar** button appears next to **Cerrar**, and the notice «Hay una versión nueva» is in view as well (the dialog is open, so the update screen did not appear). Tap **Actualizar** in the dialog: it does the same as the notice: the app restarts in the new version.
6. **Offline** with the app opened offline (so the app could not ask): the dialog shows «Actual: », «Estado: Sin conexión: no se pudo consultar» and no «Última: » line and no «Tamaño: ».
7. The menu exists only in **Pendientes**: the **Versión** item is not reachable from the sign-in screen (it has no menu) nor from the **Historial** (it has no menu).
8. Repeat 1 and 2 on **Wide**.

## Flow 8: the notice, alone and stacked

Precondition: **Installed app** on the old build, `Regar` created, **Phone** (390 px), the new build published and its download complete in the background (Flow 2, step 3), simulated clock stopped at `2026-07-15T08:00:00`.

1. **Pendientes**: the notice «Hay una versión nueva» is at the bottom edge, beside the **+** button, which it does not cover (**Not covered**), with **Actualizar** reachable.
2. Create 12 tasks `T1` to `T12` and scroll to the end: the last row is **Not covered** by the notice or by the **+** button.
3. Complete `T1`: the undo notice appears at the bottom edge and the version notice moves right above it; both are fully visible and do not overlap (the bottom of the upper one is above the top of the lower one); the undo notice has not moved from its place. Scroll to the end: the last row is **Not covered** by either of them. At `08:00:05` the undo notice goes and the version notice goes back down to the bottom edge, and the end of the list is still reachable and **Not covered**.
4. Repeat 3 with the notice «Tareas reprogramadas» (block reschedule) instead of the undo notice: the same stacking, and when it expires the version notice goes back down.
5. Open the **Historial** with the two notices stacked and scroll to the end: the last entry is **Not covered**. The version notice is the same in the **Historial**, with the same place and width as in **Pendientes**.
6. The reserved space follows the real height of what is shown: with a long task title (`Sacar la basura del patio de atrás y llevarla a la esquina` or longer) the undo notice has two lines and the last row is still **Not covered**; with the notice of one line only, no more space than needed is reserved (the last row ends above the notice, not far above).
7. Open the panel of `Regar` (full screen, **Phone**): the version notice stays visible above the **Guardar** bar, without covering the header, the tabs or **Guardar**. Scroll the content of each tab to the end: the end is **Not covered** by the notice. Complete a task before opening the panel (undo notice still in its 5 seconds): the undo notice is above **Guardar** and the version notice above it; neither covers the header, the tabs or **Guardar**.
8. In the panel, focus a text field (keyboard simulated with `visualViewport` as in `qa/panel-mobile.md`, Flow 6): with the **Guardar** bar hidden by the keyboard, the notices are above the keyboard, the version notice above the undo notice.
9. With unsaved changes in the panel, tap **Actualizar**: the browser confirmation of leaving the page appears; cancel it and wait 4 seconds: nothing was lost (the page is the same document, the notice stays, the panel and its changes are intact, both caches, the old version's and the new one's, are still stored, a file of the old version that the new build no longer has under that name is still served to the page and the lazy emoji picker still opens). Tap **Actualizar** again: the confirmation appears again; accept it: the app restarts in the new version and, once started, only the new version's cache (plus the fonts) is stored.
10. **Offline** (the strip is shown at the top): the notice stays visible at the bottom and the two are visible at once, not overlapping. Tap **Actualizar**: the app restarts and opens the new version offline (the data intact).
11. Without a session (sign-in screen): the notice is at the bottom edge with the same width as the undo notice; the **Versión** item does not exist there.
12. The notice is not on the loading screen nor on the update screen: reload and check both while they are open.
13. Repeat 1 to 3, 5 and 7 on **Wide**.

## Flow 9: the version and what the build writes

1. Build the app (`vite build`, as `npm run deploy` does before publishing) and read `build/_app/version.json`: it has `version` (the build timestamp), `number` (an integer) and `files` (each file of the version with its `size` in bytes: the precache, the fonts and the emoji set). `number` equals the number of commits of the history that is built (`git rev-list --count HEAD`), not a hand-set value and not the version of `package.json` (`2.0.0`); the sum of the sizes of `files` is the size of the whole download for a device that stores nothing.
2. Make a commit and build again: `number` is one more and `version` is later. Building twice without a commit gives the same `number`.
3. Serve it as the **new** build: the update screen and the **Versión** dialog show «Versión N · <date and time of the build in local time, month in words, 24 h>» (for example «Versión 412 · 24 de noviembre de 2026 · 11:20»), with N equal to `number`. `2.0.0` is not shown anywhere.
4. The file is read from the network and not from the service worker's cache, without reloading: it is requested each time the app opens (with a connection) or comes back from the background, and not otherwise; it is not in the precache.

## Flow 10: where the notice and the screen are not

1. The update screen never shows the notice «Hay una versión nueva», nor the **Versión** item.
2. The loading screen has no text, no button and no progress: with the answer pending and a new version published, it looks exactly as in `qa/bundled-font.md`, Flow 9, until it becomes the update screen.
3. The notice does not show on the update screen even with the download complete in the background: it is restarted at once instead (Flow 3, step 5).

## Flow 11: how the update screen looks

Precondition: the update screen open at «Descargando 45 %».

1. **Light theme** and **Dark theme**: it follows the system theme, and no flash of another color appears when it appears or goes away.
2. **Reduced motion**: the icon is still (`element.getAnimations()` has no animation); without it, the icon has the soft pulse of the loading screen. With **Reduced motion** the bar still advances when the download advances.
3. The text is drawn with the font of the installed version (Atkinson) and the fallback if it is missing; the new fonts are not used until the restart (the font that draws the status line, read with CDP `CSS.getPlatformFontsForNode`, is the one of the old build).
4. **Phone** (390 px) and **Wide**: the button «Continuar sin actualizar» is in view without scrolling and is **Not covered** by the bottom edge of the screen. **Offline**, with the strip shown at the top: the button is still in view and **Not covered**, and the strip does not cover any element of the screen. With a very small height (390x500 px) the button is still in view without scrolling.
5. With the orientation spy of `qa/portrait-orientation.md`: the screen does not call `screen.orientation.lock` or `unlock` and no rule rotates its content.

## Flow 12: it is local to each device

1. On a device A with the new version found and «Continuar sin actualizar» tapped, and on a device B (same account) with the old build and nothing found: B's **Versión** dialog does not show what A learned. In the Firestore Emulator there is no new document or field with version data.
2. A device that never opened the app has no update screen (Flow 6, step 6).
3. Two windows of the same device: each keeps the version it was loaded with until it is reloaded, opened again or comes back from the background (Flow 3, step 5).

## Flow 13: the fonts and the emoji set inside the single progress

Precondition: **Installed app** on the old build with the fonts and the set stored; the new build changes the emoji set (and, in another run, the fonts).

1. Open the app: the update screen shows a size that includes the set (about 5.8 MB more) and the fonts that changed, computed from `_app/version.json`; a new build that changes neither shows only the precache («1,4 MB»-like).
2. The bar and the percentage are one only for the whole download: with the set held at its end the percentage stops below 100 % and the screen does not restart; there is no second bar or second percentage.
3. The fonts and the set are not requested from an external service (**Block external services** of `qa/bundled-font.md`) and, once the download finishes and the app restarts, work offline, also an emoji never seen on that device.
4. After a cap of 10 s with Noto not downloaded (the situation of `qa/bundled-font.md`, Flow 9, steps 20 to 22), publish the new build that changes the set: the update screen downloads it; once Noto is stored the memory of the cap is forgotten (the next opening waits for Noto as the first one did when it is not stored), whichever screen stored it: after «Continuar sin actualizar», the background download that stores Noto forgets it too.
5. The installation does not depend on the font: with a failure on a font file of the new build, the update screen stays and, after «Continuar sin actualizar», the app keeps working offline with the old version.
