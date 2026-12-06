# Stream One for Roku and Apple TV

Start with a free Roku developer install, then run the same catalog and playback flow in the tvOS Simulator and on a paired Apple TV. Keep the web app as the phone and desktop client.

## Cost and distribution

| Platform | First install | Public distribution |
| --- | --- | --- |
| Roku | Free developer enrollment. Use Developer Mode and the Development Application Installer on a Roku you already own. | Roku charges no developer or publishing fee. The app must pass Roku certification and meet content rights requirements. |
| Apple TV | Free Xcode and tvOS Simulator on a compatible Mac. Try the physical Apple TV from Xcode using a free Personal Team. Apple lists seven-day provisioning profiles, so a personal install may need reinstalling. | Apple Developer Program membership is normally US$99 per year for App Store distribution, even for a free-to-download app. |

[Roku development overview](https://developer.roku.com/dev/docs/roku-overview) · [Roku developer install](https://developer.roku.com/dev/docs/developer-setup) · [Roku certification](https://developer.roku.com/dev/docs/certification) · [Apple developer accounts](https://developer.apple.com/help/account/basics/about-your-developer-account/) · [Apple Developer Program](https://developer.apple.com/programs/) · [Xcode device pairing](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices)

## Shared catalog, native players

- **Catalog.** Publish a small, versioned TV catalog alongside the existing GitHub Pages site. Reuse stable title and episode IDs, existing posters, synopses, ratings, and categories. Preserve the 1980 cutoff and PG-13 or TV-14 ceiling. Give TV sources explicit HTTPS URLs, formats, and records of permission for native playback. Treat the web export’s `embedded` field as web availability only.
- **Roku.** Use BrightScript and SceneGraph for remote-friendly shelves, a details screen, and a single SceneGraph Video node. Start with HLS or an H.264/AAC MP4. Use a visible focus state, close playback on Back, and return focus to the title or episode.
- **Apple TV.** Use SwiftUI for the same shelves and details, and AVKit’s system player for Siri Remote playback. Fetch the JSON catalog and play the same authorized HLS or MP4 source.
- **Source eligibility.** The current web catalog depends heavily on YouTube embeds. A YouTube watch URL or iframe ID supplies web playback. A title enters the first TV catalog when we have a direct stream explicitly authorized for native playback and can verify it on the target. Keep a series in the TV Complete shelf only when every episode has an eligible source for that platform. Exclude web-only items from the TV shelves. Keep any expiring authorization outside the static catalog.
- **Hosting.** Keep the JSON and artwork on GitHub Pages. Use authorized provider streams for full-length media. The existing 12-second, Creative Commons Big Buck Bunny clip provides a starting file for the device smoke test.

[Roku Video node playback](https://developer.roku.com/dev/docs/playing-videos) · [Roku streaming specifications](https://developer.roku.com/dev/docs/media) · [Apple AVPlayer](https://developer.apple.com/documentation/avfoundation/avplayer/) · [Apple tvOS playback](https://developer.apple.com/documentation/avkit/customizing-the-tvos-playback-experience) · [YouTube Terms](https://www.youtube.com/t/terms)

## Accounts and resume

Use one Supabase Auth project for web, Roku, and Apple TV. The current checkout contains the web account code and per-user watch progress schema, but has no project URL configured. Web favorites currently use local storage and need a per-user database table before they can sync. The existing watch progress constraint accepts legacy YouTube IDs and the Big Buck Bunny key. Plan a migration that preserves those rows and accepts stable IDs for TV movies and episodes.

After guest playback works, enable sign-in and verify that Jeremy and Brent have separate Continue Watching and My List rows. Scope both tables to the signed-in account with row-level security. Use the public client key and viewer sessions on clients. Start with sign-in on the TV. Add a short-lived, single-use pairing code later if remote typing proves cumbersome. Keep videos out of Supabase to limit bandwidth. Its free plan covers a household test within its quotas, and a low-activity project can pause.

[Stream One account setup](../accounts/README.md) · [Watch progress schema](../accounts/schema.sql) · [Supabase pricing](https://supabase.com/pricing)

## Build and verify in order

1. **Roku smoke test.** Create a sideloadable ZIP that fetches the TV catalog, opens a title with the remote, plays the test clip, and returns to the shelf. Then repeat with an authorized full-length source.
2. **Apple TV smoke test.** Build the equivalent in Xcode, run it in the tvOS Simulator, then pair a physical Apple TV. Verify startup, seeking, pause, Back, and focus on the device.
3. **Account test.** Sign in to the same account on web and TV, pause a title, and resume it on the other client. Sign in as a second viewer and check that their history and favorites are separate. Verify sign-out clears the prior viewer from the TV.
4. **Distribution.** Keep using personal installs for free testing. Consider Roku Store submission once its device and rights checks pass. Decide on paid Apple distribution only if a permanent, public Apple TV install is needed.

This document records the design. Native projects, device installs, and TV catalog playback are pending.
