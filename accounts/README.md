# Stream One accounts

Accounts are enabled when `config.js` contains a Supabase project URL and its public publishable key. Unconfigured builds can still play the existing catalog.

1. In a Supabase project, run `schema.sql` in the SQL Editor.
2. Enable email signups with email confirmation. Set the authentication Site URL and allowed redirect URL to `https://chosenmarketingai-blip.github.io/Tv-app1/`.
3. Put the project HTTPS URL and **publishable** key in `config.js` and deploy the site. Keep any secret or service-role key out of the repository.

Signed-in viewers resume individual YouTube movies and episodes and the native Big Buck Bunny stream from their last saved point. **Continue Watching** on Home and inside Account opens recent items, with the latest saved movie or episode first. Playback positions are saved every ten seconds and on pause when the player reports a position. Live TV and provider playlists have no resume support. Provider-side embed restrictions still apply.

GitHub Pages files and the original provider videos are public. The sign-in requirement applies to Stream One's playback controls. Supabase row-level security controls access to each account's progress rows.
