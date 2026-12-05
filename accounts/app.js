(function () {
  const config = window.streamOneAccountConfig;
  if (!config?.url || !config.publishableKey) return;

  const progress = new Map();
  let client, session, dialog, button, status, form, history, signOut, signUp, signIn;
  let ready = false;
  let stateVersion = 0;
  let syncError = "";
  let saveQueue = Promise.resolve();
  let youTubeReady;
  let stopTracking = () => {};

  function openDialog() {
    if (dialog && !dialog.open) dialog.showModal();
  }

  function refresh() {
    const signedIn = Boolean(session);
    button.textContent = signedIn ? "Account" : "Sign in";
    form.hidden = signedIn;
    signOut.hidden = !signedIn;
    history.hidden = !signedIn;
    history.replaceChildren();
    const rows = recentItems();
    showHome(rows);
    if (!signedIn) return;

    const heading = document.createElement("h3");
    heading.textContent = "Continue Watching";
    history.append(heading);
    if (rows.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = ready ? "No saved positions yet." : "Loading watch progress…";
      history.append(empty);
    }
    for (const row of rows.slice(0, 12)) history.append(resumeButton(row));
  }

  function recentItems() {
    if (!session || !ready || !progress.size) return [];
    const byKey = new Map(window.streamOneWatchItems().map(item => [item.key, item]));
    return [...progress.entries()]
      .filter(([key, value]) => value.position_seconds > 0 && byKey.has(key))
      .sort(([, a], [, b]) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
      .map(([key, value]) => ({ item: byKey.get(key), seconds: value.position_seconds }));
  }

  function resumeButton({ item, seconds }) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.title + " · " + formatTime(seconds);
    button.onclick = () => {
      if (dialog.open) dialog.close();
      item.open();
    };
    return button;
  }

  function showHome(rows = recentItems()) {
    const section = document.querySelector("[data-continue-home]");
    if (!section) return;
    section.replaceChildren();
    section.hidden = rows.length === 0;
    if (!rows.length) return;
    const heading = document.createElement("h2");
    heading.textContent = "Continue Watching";
    const rail = document.createElement("div");
    rail.className = "continue-home-rail";
    for (const row of rows.slice(0, 6)) rail.append(resumeButton(row));
    section.append(heading, rail);
  }

  function formatTime(seconds) {
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  async function applySession(next) {
    if (next?.user.id === session?.user.id && Boolean(next) === Boolean(session) && ready) {
      session = next;
      return;
    }

    const userChanged = next?.user.id !== session?.user.id;
    const version = ++stateVersion;
    stopTracking();
    session = next;
    progress.clear();
    ready = !next;
    syncError = "";
    if (userChanged) window.streamOneStopPlayback();
    status.textContent = next ? "Loading watch progress…" : "";
    refresh();
    if (!next) return;

    try {
      const { data, error } = await client.from("watch_progress")
        .select("media_key,position_seconds,updated_at").order("updated_at", { ascending: false }).limit(500);
      if (version !== stateVersion) return;
      if (error) throw error;
      for (const row of data) progress.set(row.media_key, row);
    } catch {
      if (version !== stateVersion) return;
      syncError = "Watch progress could not be loaded.";
    }
    ready = true;
    status.textContent = syncError || "Signed in as " + (next.user.user_metadata?.display_name || next.user.email);
    refresh();
  }

  function canPlay() {
    if (session && ready) return true;
    openDialog();
    if (status && !syncError) status.textContent = session ? "Loading watch progress…" : "Sign in to watch and save your place.";
    return false;
  }

  function saved(key) {
    return progress.get(key)?.position_seconds || 0;
  }

  function startTracking(element, key, position) {
    const user = session?.user.id;
    if (!user || !ready || syncError) return;
    stopTracking();
    let lastSaved = saved(key);
    let closed = false;

    function save(ended = false) {
      if (closed || session?.user.id !== user) return;
      let current;
      try { current = position(); } catch { return; }
      if (!ended && (!Number.isFinite(current) || current < 1)) return;
      const seconds = ended ? 0 : Math.min(86400, Math.floor(current));
      if (seconds === lastSaved) return;
      lastSaved = seconds;
      const row = {
        user_id: user,
        media_key: key,
        position_seconds: seconds,
        updated_at: new Date().toISOString(),
      };
      progress.set(key, row);
      saveQueue = saveQueue.then(async () => {
        if (session?.user.id !== user) return;
        try {
          const { error } = await client.from("watch_progress").upsert(row);
          if (error) throw error;
        } catch {
          if (session?.user.id === user) {
            if (lastSaved === seconds) lastSaved = -1;
            status.textContent = "Could not sync your latest watch position.";
          }
        }
      });
    }

    const interval = setInterval(() => save(), 10000);
    const onHide = () => { if (document.visibilityState === "hidden") save(); };
    const observer = new MutationObserver(() => {
      if (!element.isConnected) cleanup();
    });
    observer.observe(document.querySelector("main"), { childList: true, subtree: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", saveOnExit);

    function saveOnExit() { save(); }
    function cleanup() {
      if (closed) return;
      save();
      closed = true;
      clearInterval(interval);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", saveOnExit);
    }

    stopTracking = cleanup;
    return save;
  }

  function trackNative(video, key) {
    const offset = saved(key);
    if (offset) video.addEventListener("loadedmetadata", () => {
      if (offset < video.duration) video.currentTime = offset;
    }, { once: true });
    const save = startTracking(video, key, () => video.ended ? 0 : video.currentTime);
    if (!save) return;
    video.addEventListener("pause", () => { if (!video.ended) save(); });
    video.addEventListener("ended", () => save(true));
  }

  function loadYouTube() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!youTubeReady) {
      youTubeReady = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        const timeout = setTimeout(() => {
          script.remove();
          reject(new Error("YouTube player API timed out."));
        }, 12000);
        window.onYouTubeIframeAPIReady = () => {
          clearTimeout(timeout);
          resolve(window.YT);
        };
        script.onerror = () => {
          clearTimeout(timeout);
          script.remove();
          reject(new Error("YouTube player API unavailable."));
        };
        document.head.append(script);
      }).catch(error => {
        youTubeReady = undefined;
        throw error;
      });
    }
    return youTubeReady;
  }

  function trackYouTube(frame, key) {
    if (!session || !ready) return;
    const viewer = session.user.id;
    loadYouTube().then(YT => {
      if (!frame.isConnected || session?.user.id !== viewer) return;
      let save;
      let ended = false;
      new YT.Player(frame, {
        events: {
          onReady(event) {
            if (!frame.isConnected || session?.user.id !== viewer) return;
            save = startTracking(frame, key, () => ended ? 0 : event.target.getCurrentTime());
          },
          onStateChange(event) {
            if (!frame.isConnected || session?.user.id !== viewer) return;
            ended = event.data === YT.PlayerState.ENDED;
            if (ended) save?.(true);
            else if (event.data === YT.PlayerState.PAUSED) save?.();
          },
        },
      });
    }).catch(() => {
      if (frame.isConnected) {
        const notice = frame.closest(".player48")?.querySelector(".status48");
        if (notice) notice.textContent += " Watch progress is unavailable for this player.";
      }
    });
  }

  async function init() {
    button = document.createElement("button");
    button.textContent = "Sign in";
    document.getElementById("streamBackBar").append(button);
    dialog = document.createElement("dialog");
    dialog.className = "stream-account";
    dialog.innerHTML = `
      <h2>Stream One account</h2>
      <p role="status">Connecting to accounts…</p>
      <form>
        <label>Email <input required name="email" type="email" autocomplete="email"></label>
        <label>Display name (for new accounts) <input name="displayName" autocomplete="name" maxlength="60"></label>
        <label>Password <input required name="password" type="password" autocomplete="current-password"></label>
        <button type="submit" value="signin" disabled>Sign in</button>
        <button type="submit" value="signup" disabled>Create account</button>
      </form>
      <div data-history hidden></div>
      <button type="button" data-signout hidden>Sign out</button>
      <button type="button" data-close>Close</button>`;
    document.body.append(dialog);
    status = dialog.querySelector("[role=status]");
    form = dialog.querySelector("form");
    history = dialog.querySelector("[data-history]");
    signOut = dialog.querySelector("[data-signout]");
    signIn = form.querySelector('[value="signin"]');
    signUp = form.querySelector('[value="signup"]');
    dialog.querySelector("[data-close]").onclick = () => dialog.close();
    button.onclick = () => { refresh(); openDialog(); };
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm");
      client = createClient(config.url, config.publishableKey);
      const initial = await client.auth.getSession();
      if (initial.error) throw initial.error;
      await applySession(initial.data.session);
      client.auth.onAuthStateChange((_event, next) => { setTimeout(() => void applySession(next), 0); });
    } catch {
      syncError = "Could not connect to Stream One accounts.";
      status.textContent = syncError;
      return;
    }
    signUp.disabled = signIn.disabled = false;
    form.onsubmit = async event => {
      event.preventDefault();
      const creating = event.submitter === signUp;
      const { email, password, displayName } = Object.fromEntries(new FormData(form));
      if (creating && password.length < 12) {
        status.textContent = "Choose a password with at least 12 characters.";
        return;
      }

      signUp.disabled = signIn.disabled = true;
      try {
        const credentials = { email: email.trim(), password };
        const { data, error } = creating
          ? await client.auth.signUp({ ...credentials, options: { emailRedirectTo: new URL("./", location.href).href, data: { display_name: displayName.trim().slice(0, 60) } } })
          : await client.auth.signInWithPassword(credentials);
        if (error) {
          status.textContent = creating ? "Could not create the account. Check your details and try again." : "Could not sign in. Check your email and password.";
          return;
        }
        form.reset();
        if (data.session) await applySession(data.session);
        else status.textContent = "Check your email to confirm your account, then sign in.";
      } catch {
        status.textContent = "Could not connect to Stream One accounts.";
      } finally {
        signUp.disabled = signIn.disabled = false;
      }
    };
    signOut.onclick = async () => {
      stopTracking();
      await saveQueue;
      try {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
        await applySession(null);
      } catch {
        status.textContent = "Could not sign out. Try again.";
      }
    };
  }
  window.streamOneAccounts = { canPlay, saved, trackNative, trackYouTube, showHome };
  document.addEventListener("DOMContentLoaded", init, { once: true });
})();
