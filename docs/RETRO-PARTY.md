# PlayNest OS · Retro Party redesign

Branch: `feature/retro-party-redesign`, based on the current development branch `feature/playnest-alpha` at `0bed703`. The existing account/session/database APIs, friends, private messaging, moderation, chat, shared drawing, quiz engine and procedural house are retained. No SQLite migration or new runtime dependency is introduced.

## Desktop and windows

The sidebar and marketing banner have been replaced by an original desktop with eight shortcuts, a direct guest nickname/create/join form, a Start menu and bottom taskbar. Pixel icons, logo, cursors, CSS characters and nine Web Audio melodies are authored in the client. They do not use Windows or Gartic resources.

`desktop.ts` owns open windows, focus order, minimization, position constraints and browser-local preferences. `OSWindow.tsx` provides pointer-captured title-bar dragging, active/inactive chrome, close/minimize buttons and focus switching. Drag previews are transient; positions are saved at the end of a drag. Desktop windows are constrained below the top strip and above the taskbar. On screens up to 760 px, the active window fills the available screen; desktop geometry is retained for returning to a larger viewport. The taskbar restores minimized windows. Closing a room window asks whether to minimize or actually leave, so a cosmetic close never silently disconnects the player.

Window layout, wallpaper (three choices), title accent (three choices), sound volume/mute and OS theme are stored in localStorage on this browser. Profiles, account settings, avatar customization and game history continue to use SQLite. The system clock uses the browser's locale/timezone. Window size adapts to viewport bounds; user-resizable windows are not part of this iteration.

## Lobby and games

The lobby shows large pixel avatars, invitations, room controls, selected activity, round count, round time and real per-player readiness. The host starts the game only when at least two connected participants are ready. The host is initially ready. Changing game settings resets other participants' ready flags; returning from results also resets readiness. These rules are checked on the server for every event. Non-owners cannot edit game settings, kick players or launch games.

Draw supports 2–8 rounds and 30/60/90-second clocks. Quiz supports 3–8 rounds (limited by the question set) and 10/20/30-second clocks. Custom validated quiz sets still work. Draw now uses an old paint-editor layout; Quiz uses a bright TV-show stage. Round banners, urgency clocks, rankings, trophy and confetti animations stay on the client and honor reduced-motion settings. Other catalog games remain marked as upcoming; no new game is simulated by this redesign.

The original shared 3D house is available inside an expandable lobby section. It is lazy-loaded on request, and its render loop/input stops when its room window is not active. Keyboard, touch joystick, chat and server movement checks remain in place.

## Sound and small details

`sound.ts` synthesizes short, original square/triangle-wave melodies for boot, window open, button, friend join, incoming message, round start, game end, victory and error. The browser audio context unlocks after a user gesture. Master volume/mute applies to all sounds; both the tray and control panel expose it. The sound library lets users preview each melody. Audio is optional when unsupported, with no network media or server processing.

The desktop includes a short decorative boot screen, humorous error headings and a small keyboard Easter egg: type `nest` outside text inputs. Sound timing is affected by the browser's autoplay/background-tab policies. No voice chat is enabled.

## Validation

Use Node.js 24 LTS:

```sh
npm ci
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite uses the built app on **3100**, separately from a private preview on 3000. Existing server integration coverage is retained and extended with readiness/settings authorization, ready reset, input validation and configurable round clocks. Browser checks cover the full two-player Draw/Quiz loop, invitations, room closure, chat, shared strokes, secret isolation, 3D movement, window dragging/persistence/minimize/close/focus, personalization and mobile controls.

Known release limits from Alpha still apply: in-memory rooms do not survive restart; reports require human review; the remaining games and voice are not implemented. Full manual audio listening, iOS Safari and physical low-end-device testing are still needed. VPS files are provided, but nothing has been deployed to a VPS by this redesign.

Validation completed in Cloud: strict type checking, 9 server/integration tests, production client/server build and 3 Playwright scenarios all pass. The final browser run finished in 39.6 seconds with no JavaScript page errors in the checked scenarios. The initial client bundle is approximately 340 KB (106 KB gzip); CSS is 91 KB (20 KB gzip), and the unchanged 3D dependency is loaded only when opening the house. No package or lockfile changes were required. Screenshots are saved in `test-results/retro-*.png` and uploaded by CI for visual review. Physical-device and human audio listening checks remain outstanding.
