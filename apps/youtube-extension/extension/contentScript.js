(() => {
  const OVERLAY_ID = "tutu-look-out-overlay";
  const LIMIT_OVERLAY_ID = "tutu-daily-limit-overlay";
  const TIMER_ID = "tutu-break-timer";
  const GUIDE_DIAGNOSTICS_ID = "tujo-point-guide-diagnostics";
  const BREAK_INTERVAL_MS = 18 * 60 * 1000;
  const BREAK_DURATION_MS = 120 * 1000;
  const INACTIVITY_TIMEOUT_MS = 3 * 1000;
  const ACCUMULATED_STORAGE_KEY = "tutu-look-out-accumulated-ms";
  const BREAK_STORAGE_KEY = "tutu-look-out-active-break";
  const TIMER_VISIBLE_KEY = "tutu-timer-visible";
  const DAILY_STATE_KEY = "tujo-point-youtube-daily-state";
  const USAGE_SYNC_KEY = "tujo-point-youtube-usage-sync";
  const TARGET = "youtube";
  const CONFIG = globalThis.__TUJO_POINT_CONFIG__ || {};
  const API_BASE_URL = typeof CONFIG.convexSiteUrl === "string" ? CONFIG.convexSiteUrl.replace(/\/+$/, "") : "";
  const DEFAULT_DAILY_MINUTES = Number(CONFIG.fallbackDailyMinutes ?? 60);
  const USAGE_BUCKET_SECONDS = Number(CONFIG.usageBucketSeconds ?? 15);
  const DEFAULT_EXTENSION_COST_POINTS = Number(CONFIG.defaultExtensionCostPoints ?? 5);
  const DEFAULT_EXTENSION_MINUTES = Number(CONFIG.defaultExtensionMinutes ?? 15);
  const getExtensionAssetUrl = (assetPath) =>
    globalThis.chrome && typeof globalThis.chrome.runtime?.getURL === "function"
      ? globalThis.chrome.runtime.getURL(assetPath)
      : "";
  const TUJO_IMAGE_URL = getExtensionAssetUrl("tujo.png");
  const MEOW_SOUND_URLS = [1, 2, 3, 4, 5]
    .map((index) => getExtensionAssetUrl(`meow/${index}.mp3`))
    .filter(Boolean);
  const LIGHT_UI_THEME = {
    overlayBackdrop:
      "radial-gradient(circle at top, rgba(255, 227, 173, 0.72), rgba(255, 248, 236, 0.97) 50%), #fffaf1",
    overlayText: "#33230e",
    overlayMutedText: "rgba(74, 55, 25, 0.8)",
    overlaySubtleText: "rgba(102, 76, 35, 0.78)",
    cardBackground: "linear-gradient(180deg, rgba(255, 252, 246, 0.98), rgba(252, 244, 228, 0.99))",
    cardBorder: "1px solid rgba(176, 137, 56, 0.22)",
    cardShadow: "0 30px 90px rgba(147, 108, 46, 0.16)",
    imageShadow: "drop-shadow(0 18px 30px rgba(165, 124, 52, 0.18))",
    balance: "#a16b1f",
    panelBackground: "linear-gradient(180deg, rgba(255, 252, 246, 0.98), rgba(250, 243, 228, 0.98))",
    panelBorder: "1px solid rgba(176, 137, 56, 0.2)",
    panelShadow: "0 16px 40px rgba(167, 126, 47, 0.16)",
    panelText: "#3b2a12",
    panelMutedText: "#8a7350",
    pillBorder: "1px solid rgba(176, 137, 56, 0.18)",
    pillBackground: "rgba(240, 182, 63, 0.12)",
    buttonBorder: "1px solid rgba(176, 137, 56, 0.22)",
    buttonBackground: "rgba(255, 249, 239, 0.92)",
    timerBackground: "rgba(255, 251, 244, 0.94)",
    timerBorder: "1px solid rgba(176, 137, 56, 0.22)",
    timerShadow: "0 12px 30px rgba(167, 126, 47, 0.18)"
  };

  if (window.__tutuLookOutsideLoaded) {
    return;
  }
  window.__tutuLookOutsideLoaded = true;

  const state = {
    video: null,
    playingSince: null,
    accumulatedMs: loadAccumulatedMs(),
    playbackTickerId: null,
    overlayTimeoutId: null,
    overlayAnimationFrame: null,
    overlayActive: false,
    limitOverlayActive: false,
    wasPlayingBeforeBreak: false,
    wasPlayingBeforeLimit: false,
    inactivityTimeoutId: null,
    breakDeadline: null,
    fullscreenPrimed: false,
    theaterModeCheckTimeoutId: null,
    lastTheaterModeState: null,
    timerUpdateIntervalId: null,
    timerVisible: loadTimerVisibility(),
    dailyState: loadDailyState(),
    dailyUsageRemainderMs: 0,
    usageBuckets: loadUsageBuckets(),
    lastStateRefreshAt: 0,
    purchaseBusy: false,
    activeMeowAudio: null,
    lastMeowIndex: -1,
    syncInFlightCount: 0,
    lastSyncSucceededAt: 0,
    lastSyncFailedAt: 0
  };

  applyStoredBreakState();
  ensureDailyStateCurrent();

  const observer = new MutationObserver(() => {
    attachToVideo(findPrimaryVideo());
    debouncedRemoveShorts();
    scheduleGuideDiagnosticsUpdate();
  });

  let shortsRemovalTimeoutId = null;
  let guideDiagnosticsTimeoutId = null;
  function debouncedRemoveShorts() {
    if (shortsRemovalTimeoutId != null) {
      return;
    }
    shortsRemovalTimeoutId = window.setTimeout(() => {
      shortsRemovalTimeoutId = null;
      removeShortsElements();
    }, 200);
  }

  function scheduleGuideDiagnosticsUpdate(delay = 200) {
    if (guideDiagnosticsTimeoutId != null) {
      return;
    }

    guideDiagnosticsTimeoutId = window.setTimeout(() => {
      guideDiagnosticsTimeoutId = null;
      updateGuideDiagnostics();
    }, delay);
  }
  
  const theaterModeObserver = new MutationObserver(() => {
    // Only check if theater mode was disabled (debounced)
    debouncedTheaterModeCheck();
  });

  function canUseRemoteState() {
    return API_BASE_URL.length > 0;
  }

  function buildFallbackDailyState() {
    return normalizeDailyState({
      target: TARGET,
      displayName: "YouTube",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      localDate: getLocalDateKey(),
      isActive: true,
      breakIntervalMinutes: 18,
      breakDurationMinutes: 2,
      baseDailyMinutes: DEFAULT_DAILY_MINUTES,
      activeUsedSeconds: 0,
      extraGrantedMinutes: 0,
      remainingSeconds: DEFAULT_DAILY_MINUTES * 60,
      purchaseTicket: {
        id: null,
        name: "More YouTube Time",
        costPoints: DEFAULT_EXTENSION_COST_POINTS,
        grantedMinutes: DEFAULT_EXTENSION_MINUTES,
        pointTypeName: "Screen",
        pointBalance: 0,
        isAvailable: false
      }
    });
  }

  function normalizePurchaseTicket(ticket, remainingSeconds) {
    if (!ticket || typeof ticket !== "object") {
      return null;
    }

    const safeRemainingSeconds = Math.max(0, Math.floor(Number(remainingSeconds) || 0));
    const safePointBalance = Math.max(0, Math.floor(Number(ticket.pointBalance) || 0));

    return {
      id: typeof ticket.id === "string" ? ticket.id : null,
      name: typeof ticket.name === "string" ? ticket.name : "More YouTube Time",
      costPoints: Math.max(0, Math.floor(Number(ticket.costPoints) || DEFAULT_EXTENSION_COST_POINTS)),
      grantedMinutes: Math.max(0, Math.floor(Number(ticket.grantedMinutes) || DEFAULT_EXTENSION_MINUTES)),
      pointTypeName: typeof ticket.pointTypeName === "string" ? ticket.pointTypeName : "Screen",
      pointBalance: safePointBalance,
      isAvailable: safeRemainingSeconds <= 0
    };
  }

  function normalizeDailyState(nextState) {
    if (!nextState || typeof nextState !== "object") {
      return buildFallbackDailyState();
    }

    const remainingSeconds = Math.max(0, Math.floor(Number(nextState.remainingSeconds) || 0));

    return {
      ...nextState,
      activeUsedSeconds: Math.max(0, Math.floor(Number(nextState.activeUsedSeconds) || 0)),
      extraGrantedMinutes: Math.max(0, Math.floor(Number(nextState.extraGrantedMinutes) || 0)),
      remainingSeconds,
      purchaseTicket: normalizePurchaseTicket(nextState.purchaseTicket, remainingSeconds)
    };
  }

  function canPurchaseMoreTime() {
    return Boolean(
      state.dailyState?.purchaseTicket &&
      state.dailyState.purchaseTicket.isAvailable &&
      state.dailyState.remainingSeconds <= 0
    );
  }

  function formatPointBalance() {
    const ticket = state.dailyState?.purchaseTicket;
    if (!ticket) {
      return "";
    }

    return `Balance: ${ticket.pointBalance} ${ticket.pointTypeName} point${ticket.pointBalance === 1 ? "" : "s"}`;
  }

  function pickRandomMeowUrl() {
    if (MEOW_SOUND_URLS.length === 0) {
      return null;
    }

    let nextIndex = Math.floor(Math.random() * MEOW_SOUND_URLS.length);
    if (MEOW_SOUND_URLS.length > 1 && nextIndex === state.lastMeowIndex) {
      nextIndex = (nextIndex + 1) % MEOW_SOUND_URLS.length;
    }

    state.lastMeowIndex = nextIndex;
    return MEOW_SOUND_URLS[nextIndex];
  }

  async function playRandomMeow() {
    const meowUrl = pickRandomMeowUrl();
    if (!meowUrl) {
      return;
    }

    // Content-script Audio is subject to the site's autoplay and CSP policies.
    // Play notifications in an extension-owned document instead.
    if (typeof globalThis.chrome?.runtime?.sendMessage === "function") {
      try {
        const result = await chrome.runtime.sendMessage({
          target: "tujo-audio-worker", type: "play-meow", index: state.lastMeowIndex + 1
        });
        if (result?.ok) return;
      } catch (error) {
        console.debug("TuJo audio service unavailable; trying page audio", error);
      }
    }

    try {
      if (state.activeMeowAudio) {
        state.activeMeowAudio.pause();
        state.activeMeowAudio.currentTime = 0;
      }

      const audio = new Audio(meowUrl);
      audio.volume = 0.95;
      audio.addEventListener("ended", () => {
        if (state.activeMeowAudio === audio) {
          state.activeMeowAudio = null;
        }
      });
      audio.addEventListener("error", () => {
        if (state.activeMeowAudio === audio) {
          state.activeMeowAudio = null;
        }
      });
      state.activeMeowAudio = audio;

      const playAttempt = audio.play();
      if (playAttempt && typeof playAttempt.catch === "function") {
        playAttempt.catch(() => {
          if (state.activeMeowAudio === audio) {
            state.activeMeowAudio = null;
          }
        });
      }
    } catch {
      state.activeMeowAudio = null;
    }
  }

  function getUsageBucketWindow(now = Date.now()) {
    const bucketMs = USAGE_BUCKET_SECONDS * 1000;
    const bucketStart = Math.floor(now / bucketMs) * bucketMs;
    return {
      key: `${TARGET}:${bucketStart}`,
      bucketStartedAt: bucketStart
    };
  }

  function loadUsageBuckets() {
    try {
      const raw = window.localStorage.getItem(USAGE_SYNC_KEY);
      if (!raw) {
        return {};
      }

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return {};
      }

      const usageBuckets = {};
      for (const [bucketKey, value] of Object.entries(parsed)) {
        if (!value || typeof value !== "object") {
          continue;
        }

        const bucketStartedAt = Number(value.bucketStartedAt);
        const totalSeconds = Math.floor(Number(value.totalSeconds));
        const syncedSeconds = Math.floor(Number(value.syncedSeconds));
        if (
          !Number.isFinite(bucketStartedAt) ||
          !Number.isFinite(totalSeconds) ||
          !Number.isFinite(syncedSeconds) ||
          bucketStartedAt < 0 ||
          totalSeconds < 0 ||
          syncedSeconds < 0
        ) {
          continue;
        }

        usageBuckets[bucketKey] = {
          bucketStartedAt,
          totalSeconds,
          syncedSeconds: Math.min(syncedSeconds, totalSeconds)
        };
      }

      return usageBuckets;
    } catch {
      return {};
    }
  }

  function persistUsageBuckets() {
    const currentBucketKey = getUsageBucketWindow().key;
    for (const [bucketKey, entry] of Object.entries(state.usageBuckets)) {
      if (bucketKey !== currentBucketKey && entry.totalSeconds <= entry.syncedSeconds) {
        delete state.usageBuckets[bucketKey];
      }
    }

    try {
      if (Object.keys(state.usageBuckets).length === 0) {
        window.localStorage.removeItem(USAGE_SYNC_KEY);
        return;
      }
      window.localStorage.setItem(USAGE_SYNC_KEY, JSON.stringify(state.usageBuckets));
    } catch {
      // ignore storage errors
    }
  }

  function hasPendingUsage(entry) {
    return entry.totalSeconds > entry.syncedSeconds;
  }

  function getPendingUsageSeconds() {
    return Object.values(state.usageBuckets).reduce(
      (sum, entry) => sum + Math.max(0, entry.totalSeconds - entry.syncedSeconds),
      0,
    );
  }

  function beginSyncActivity() {
    state.syncInFlightCount += 1;
    updateGuideDiagnostics();
  }

  function endSyncActivity(success) {
    state.syncInFlightCount = Math.max(0, state.syncInFlightCount - 1);
    if (success === true) {
      state.lastSyncSucceededAt = Date.now();
    } else if (success === false) {
      state.lastSyncFailedAt = Date.now();
    }
    updateGuideDiagnostics();
  }

  function getSyncDiagnostics() {
    const pendingSeconds = getPendingUsageSeconds();

    if (!canUseRemoteState()) {
      return { text: "Local only", tone: "muted" };
    }

    if (state.syncInFlightCount > 0) {
      return { text: "Sending to Convex", tone: "live" };
    }

    if (pendingSeconds > 0) {
      const shouldRetry =
        state.lastSyncFailedAt > 0 &&
        (state.lastSyncSucceededAt === 0 || state.lastSyncFailedAt >= state.lastSyncSucceededAt);

      return {
        text: shouldRetry
          ? `Retrying (${formatCompactDurationFromSeconds(pendingSeconds)} queued)`
          : `Queued (${formatCompactDurationFromSeconds(pendingSeconds)})`,
        tone: shouldRetry ? "warn" : "pending"
      };
    }

    if (state.lastSyncSucceededAt > 0) {
      return { text: "Synced with Convex", tone: "ok" };
    }

    return { text: "Convex connected", tone: "ok" };
  }

  function isScreenTimeActive() {
    return state.dailyState?.isActive !== false;
  }

  function getLocalDateKey(timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC") {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function ensureDailyStateCurrent() {
    const nextLocalDate = getLocalDateKey(state.dailyState?.timezone);
    if (!state.dailyState) {
      state.dailyState = buildFallbackDailyState();
      persistDailyState();
      return;
    }

    if (state.dailyState.localDate !== nextLocalDate) {
      state.dailyState = normalizeDailyState({
        ...state.dailyState,
        localDate: nextLocalDate,
        activeUsedSeconds: 0,
        extraGrantedMinutes: 0,
        remainingSeconds: state.dailyState.baseDailyMinutes * 60
      });
      state.dailyUsageRemainderMs = 0;
      state.lastStateRefreshAt = 0;
      persistDailyState();
      syncDailyLimitState({ resumePlayback: true });
    }
  }

  function loadDailyState() {
    try {
      const raw = window.localStorage.getItem(DAILY_STATE_KEY);
      if (!raw) {
        return buildFallbackDailyState();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.remainingSeconds !== "number") {
        return buildFallbackDailyState();
      }
      return normalizeDailyState(parsed);
    } catch {
      return buildFallbackDailyState();
    }
  }

  function persistDailyState() {
    try {
      window.localStorage.setItem(DAILY_STATE_KEY, JSON.stringify(state.dailyState));
    } catch {
      // ignore storage errors
    }
  }

  function applyDailyState(nextState) {
    const normalizedState = normalizeDailyState(nextState);
    if (!normalizedState) {
      return;
    }
    state.dailyState = normalizedState;
    persistDailyState();
    syncDailyLimitState({ resumePlayback: true });
    updateTimerDisplay();
    updateGuideDiagnostics();
  }

  function findPrimaryVideo() {
    return document.querySelector("video.html5-main-video");
  }

  function attachToVideo(video) {
    if (!video || state.video === video) {
      return;
    }

    detachFromVideo();

    state.video = video;
    state.playingSince = null;
    if (!state.overlayActive) {
      state.wasPlayingBeforeBreak = false;
    }

    video.addEventListener("play", handlePlay, { passive: true });
    video.addEventListener("pause", handlePause, { passive: true });
    video.addEventListener("ended", handleEnded, { passive: true });
    video.addEventListener("ratechange", handleRateChange, { passive: true });

    if (state.overlayActive || state.limitOverlayActive) {
      try {
        video.pause();
      } catch {
        // ignore pause errors (e.g., autoplay restrictions)
      }
    }

    ensurePlaybackTicker();
    resetInactivityTimer();
    startTimerUpdates();
    // Delay to ensure player container is ready
    window.setTimeout(() => {
      state.lastTheaterModeState = null;
      ensureTheaterMode();
    }, 200);
  }

  function detachFromVideo() {
    document.getElementById("tujo-resume-playback")?.remove();
    if (!state.video) {
      return;
    }

    commitPlayingTime();
    state.video.removeEventListener("play", handlePlay);
    state.video.removeEventListener("pause", handlePause);
    state.video.removeEventListener("ended", handleEnded);
    state.video.removeEventListener("ratechange", handleRateChange);

    state.video = null;
    state.playingSince = null;
    if (!state.overlayActive) state.wasPlayingBeforeBreak = false;
  }

  function ensurePlaybackTicker() {
    if (state.playbackTickerId != null) {
      return;
    }
    state.playbackTickerId = window.setInterval(tickPlayback, 1000);
  }

  function clearPlaybackTicker() {
    if (state.playbackTickerId == null) {
      return;
    }
    window.clearInterval(state.playbackTickerId);
    state.playbackTickerId = null;
  }

  async function refreshDailyState(force = false) {
    ensureDailyStateCurrent();
    if (!canUseRemoteState()) {
      return state.dailyState;
    }
    if (!force && Date.now() - state.lastStateRefreshAt < 10000) {
      return state.dailyState;
    }
    state.lastStateRefreshAt = Date.now();
    try {
      await flushUsageBuckets({ includeCurrentBucket: true });
      beginSyncActivity();
      const response = await fetch(`${API_BASE_URL}/adapter/state?target=${TARGET}`);
      if (!response.ok) {
        endSyncActivity(false);
        return state.dailyState;
      }
      applyDailyState(await response.json());
      endSyncActivity(true);
    } catch {
      endSyncActivity(false);
      // keep local fallback state
    }
    return state.dailyState;
  }

  function maybeRefreshDailyState() {
    if (!canUseRemoteState()) {
      return;
    }
    if (Date.now() - state.lastStateRefreshAt < 10000) {
      return;
    }
    void refreshDailyState();
  }

  function queueUsageSeconds(seconds) {
    if (seconds <= 0) {
      return;
    }

    const bucket = getUsageBucketWindow();
    const entry = state.usageBuckets[bucket.key] ?? {
      bucketStartedAt: bucket.bucketStartedAt,
      totalSeconds: 0,
      syncedSeconds: 0
    };
    entry.bucketStartedAt = bucket.bucketStartedAt;
    entry.totalSeconds += seconds;
    state.usageBuckets[bucket.key] = entry;
    persistUsageBuckets();

    const hasClosedPendingBucket = Object.entries(state.usageBuckets).some(
      ([bucketKey, usageEntry]) => bucketKey !== bucket.key && hasPendingUsage(usageEntry),
    );
    updateGuideDiagnostics();
    if (hasClosedPendingBucket) {
      void flushUsageBuckets({ includeCurrentBucket: false });
    }
  }

  async function flushUsageBuckets(options = {}) {
    const { includeCurrentBucket = true } = options;
    if (!canUseRemoteState()) {
      return;
    }

    const currentBucketKey = getUsageBucketWindow().key;
    const pendingBuckets = Object.entries(state.usageBuckets)
      .filter(([bucketKey, entry]) =>
        hasPendingUsage(entry) && (includeCurrentBucket || bucketKey !== currentBucketKey))
      .sort(([, left], [, right]) => left.bucketStartedAt - right.bucketStartedAt);

    for (const [bucketKey, entry] of pendingBuckets) {
      try {
        beginSyncActivity();
        const response = await fetch(`${API_BASE_URL}/adapter/report-usage`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            target: TARGET,
            bucketKey,
            bucketStartedAt: entry.bucketStartedAt,
            seconds: entry.totalSeconds
          })
        });
        if (!response.ok) {
          endSyncActivity(false);
          continue;
        }

        applyDailyState(await response.json());
        const latestEntry = state.usageBuckets[bucketKey];
        if (!latestEntry) {
          endSyncActivity(true);
          continue;
        }

        latestEntry.syncedSeconds = Math.max(latestEntry.syncedSeconds, entry.totalSeconds);
        const liveCurrentBucketKey = getUsageBucketWindow().key;
        if (bucketKey !== liveCurrentBucketKey && latestEntry.syncedSeconds >= latestEntry.totalSeconds) {
          delete state.usageBuckets[bucketKey];
        } else {
          state.usageBuckets[bucketKey] = latestEntry;
        }
        persistUsageBuckets();
        endSyncActivity(true);
      } catch {
        endSyncActivity(false);
        // ignore sync failures and retry later with the stored cumulative total
      }
    }
  }

  function sendPendingUsageWithBeacon() {
    if (!canUseRemoteState() || typeof navigator.sendBeacon !== "function") {
      return;
    }

    for (const [bucketKey, entry] of Object.entries(state.usageBuckets)) {
      if (!hasPendingUsage(entry)) {
        continue;
      }

      try {
        navigator.sendBeacon(
          `${API_BASE_URL}/adapter/report-usage`,
          new Blob(
            [
              JSON.stringify({
                target: TARGET,
                bucketKey,
                bucketStartedAt: entry.bucketStartedAt,
                seconds: entry.totalSeconds
              }),
            ],
            { type: "application/json" },
          ),
        );
      } catch {
        // ignore beacon errors and retry from stored state later
      }
    }
  }

  function applyDailyUsageDelta(deltaMs) {
    if (!isScreenTimeActive()) {
      return;
    }
    ensureDailyStateCurrent();
    state.dailyUsageRemainderMs += deltaMs;
    const wholeSeconds = Math.floor(state.dailyUsageRemainderMs / 1000);
    if (wholeSeconds <= 0) {
      return;
    }
    state.dailyUsageRemainderMs -= wholeSeconds * 1000;
    state.dailyState = normalizeDailyState({
      ...state.dailyState,
      activeUsedSeconds: state.dailyState.activeUsedSeconds + wholeSeconds,
      remainingSeconds: Math.max(0, state.dailyState.remainingSeconds - wholeSeconds)
    });
    persistDailyState();
    queueUsageSeconds(wholeSeconds);
    updateGuideDiagnostics();
  }

  async function purchaseMoreTime() {
    if (state.purchaseBusy) {
      return { ok: false, message: "Already trying to buy more time..." };
    }
    if (!canUseRemoteState()) {
      return { ok: false, message: "Set convexSiteUrl in extension/config.js first." };
    }
    if (!canPurchaseMoreTime()) {
      return { ok: false, message: "You can buy more time after today's limit is reached." };
    }

    state.purchaseBusy = true;
    try {
      await flushUsageBuckets({ includeCurrentBucket: true });
      beginSyncActivity();
      const response = await fetch(`${API_BASE_URL}/adapter/purchase-extension`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ target: TARGET })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        endSyncActivity(false);
        return {
          ok: false,
          message: typeof body.error === "string" ? body.error.replaceAll("_", " ") : "Purchase failed."
        };
      }
      applyDailyState(body);
      endSyncActivity(true);
      return {
        ok: true,
        message: `Added ${body.purchaseTicket?.grantedMinutes ?? DEFAULT_EXTENSION_MINUTES} more minutes.`
      };
    } catch {
      endSyncActivity(false);
      return { ok: false, message: "Purchase failed." };
    } finally {
      state.purchaseBusy = false;
    }
  }

  function tickPlayback() {
    maybeRefreshDailyState();
    const video = state.video;
    if (!video || video.paused || video.readyState < 2 || state.overlayActive || state.limitOverlayActive) {
      commitPlayingTime();
      updateTimerDisplay();
      return;
    }

    if (!isScreenTimeActive()) {
      state.playingSince = performance.now();
      updateTimerDisplay();
      return;
    }

    const now = performance.now();
    if (state.playingSince == null) {
      state.playingSince = now;
      return;
    }

    const delta = now - state.playingSince;
    state.playingSince = now;
    state.accumulatedMs += delta * Math.max(video.playbackRate, 0.1);
    applyDailyUsageDelta(delta);
    persistAccumulatedMs();
    updateTimerDisplay();

    if (state.dailyState.remainingSeconds <= 0) {
      triggerDailyLimit();
      return;
    }

    if (state.accumulatedMs >= BREAK_INTERVAL_MS) {
      triggerBreak();
    }
  }

  function commitPlayingTime() {
    const video = state.video;
    if (!video || state.playingSince == null) {
      return;
    }
    if (!isScreenTimeActive()) {
      state.playingSince = null;
      return;
    }
    const now = performance.now();
    const delta = now - state.playingSince;
    state.playingSince = null;
    state.accumulatedMs += delta * Math.max(video.playbackRate, 0.1);
    applyDailyUsageDelta(delta);
    persistAccumulatedMs();
  }

  function handlePlay() {
    if (!state.video) {
      return;
    }
    if (state.overlayActive || state.limitOverlayActive) {
      try {
        state.video.pause();
      } catch {
        // ignore pause errors
      }
      return;
    }
    document.getElementById("tujo-resume-playback")?.remove();
    state.playingSince = performance.now();
    ensurePlaybackTicker();
    resetInactivityTimer();
    startTimerUpdates();
    if (isScreenTimeActive() && state.dailyState.remainingSeconds <= 0) {
      triggerDailyLimit();
    }
  }

  function handlePause() {
    commitPlayingTime();
    clearInactivityTimer();
    updateTimerDisplay();
  }

  function handleEnded() {
    commitPlayingTime();
    clearInactivityTimer();
    updateTimerDisplay();
  }

  function handleRateChange() {
    if (!state.video || state.video.paused) {
      return;
    }
    state.playingSince = performance.now();
  }

  function primeFullscreenPermission() {
    if (state.fullscreenPrimed) {
      return;
    }
    
    // If already in fullscreen, permission is already granted
    if (isFullscreenActive()) {
      state.fullscreenPrimed = true;
      return;
    }
    
    const htmlPlayer = state.video && state.video.closest(".html5-video-player");
    if (!htmlPlayer) {
      return;
    }

    // Try to prime fullscreen permission by briefly entering and exiting fullscreen
    // This only works if called in response to a user gesture
    const playerApi = resolvePlayerApi();
    let enteredFullscreen = false;

    if (playerApi) {
      try {
        if (typeof playerApi.setFullscreen === "function") {
          playerApi.setFullscreen(true);
          enteredFullscreen = true;
        } else if (typeof playerApi.toggleFullscreen === "function") {
          if (!playerApi.isFullscreen || !playerApi.isFullscreen()) {
            playerApi.toggleFullscreen();
            enteredFullscreen = true;
          }
        }
      } catch (error) {
        console.debug("tutu: fullscreen priming via API failed", error);
      }
    }

    if (!enteredFullscreen) {
      const button = htmlPlayer.querySelector(".ytp-fullscreen-button");
      if (button) {
        button.click();
        enteredFullscreen = true;
      }
    }

    if (enteredFullscreen) {
      state.fullscreenPrimed = true;
      // Exit fullscreen immediately to restore normal view
      // Use a small delay to ensure the fullscreen API registers the permission
      window.setTimeout(() => {
        exitFullscreen();
      }, 100);
    }
  }

  function exitFullscreen() {
    const playerApi = resolvePlayerApi();
    if (playerApi) {
      try {
        if (typeof playerApi.setFullscreen === "function") {
          playerApi.setFullscreen(false);
          return;
        }
        if (typeof playerApi.toggleFullscreen === "function") {
          if (playerApi.isFullscreen && playerApi.isFullscreen()) {
            playerApi.toggleFullscreen();
            return;
          }
        }
      } catch (error) {
        console.debug("tutu: exit fullscreen via API failed", error);
      }
    }

    const htmlPlayer = state.video && state.video.closest(".html5-video-player");
    if (htmlPlayer) {
      const button = htmlPlayer.querySelector(".ytp-fullscreen-button");
      if (button) {
        button.click();
        return;
      }
    }

    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exit =
        document.exitFullscreen ||
        document.webkitExitFullscreen ||
        document.mozCancelFullScreen ||
        document.msExitFullscreen;
      if (typeof exit === "function") {
        try {
          exit.call(document);
        } catch (error) {
          console.debug("tutu: exit fullscreen via Fullscreen API failed", error);
        }
      }
    }
  }

  function triggerBreak() {
    if (!state.video || state.overlayActive || state.limitOverlayActive || !isScreenTimeActive()) {
      return;
    }

    state.overlayActive = true;
    state.wasPlayingBeforeBreak = !state.video.paused && !state.video.ended;
    state.video.pause();
    commitPlayingTime();
    state.accumulatedMs = 0;
    persistAccumulatedMs();
    updateTimerDisplay();
    clearInactivityTimer();

    state.breakDeadline = Date.now() + BREAK_DURATION_MS;
    persistBreakState({
      breakDeadline: state.breakDeadline,
      wasPlaying: state.wasPlayingBeforeBreak
    });
    playRandomMeow();
    startBreakOverlay({ force: true });
  }

  function triggerDailyLimit() {
    if (!state.video || state.limitOverlayActive || !isScreenTimeActive()) {
      return;
    }

    state.limitOverlayActive = true;
    state.wasPlayingBeforeLimit =
      state.wasPlayingBeforeBreak || (!state.video.paused && !state.video.ended);
    try {
      state.video.pause();
    } catch {
      // ignore pause errors
    }
    commitPlayingTime();
    clearInactivityTimer();
    startDailyLimitOverlay({ force: true });
  }

  function cleanupOverlay(overlay) {
    if (state.overlayAnimationFrame != null) {
      cancelAnimationFrame(state.overlayAnimationFrame);
      state.overlayAnimationFrame = null;
    }
    if (state.overlayTimeoutId != null) {
      clearTimeout(state.overlayTimeoutId);
      state.overlayTimeoutId = null;
    }
    overlay.remove();
  }

  function resetInactivityTimer() {
    clearInactivityTimer();
    if (!shouldTrackInactivity()) {
      return;
    }
    state.inactivityTimeoutId = window.setTimeout(handleInactivityTimeout, INACTIVITY_TIMEOUT_MS);
  }

  function clearInactivityTimer() {
    if (state.inactivityTimeoutId != null) {
      window.clearTimeout(state.inactivityTimeoutId);
      state.inactivityTimeoutId = null;
    }
  }

  function shouldTrackInactivity() {
    const video = state.video;
    if (!video || state.overlayActive) {
      return false;
    }
    if (video.paused || video.ended) {
      return false;
    }
    return true;
  }

  function handleInactivityTimeout() {
    state.inactivityTimeoutId = null;
    if (!shouldTrackInactivity()) {
      return;
    }
    if (isFullscreenActive()) {
      resetInactivityTimer();
      return;
    }
    attemptEnterFullscreenWithRetry();
    resetInactivityTimer();
  }

  function isFullscreenActive() {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      return true;
    }
    const player = state.video && state.video.closest(".html5-video-player");
    return Boolean(player && player.classList.contains("ytp-fullscreen"));
  }

  function resolvePlayerApi() {
    const player = state.video && state.video.closest("ytd-player");
    if (!player) {
      return null;
    }
    if (typeof player.getPlayer === "function") {
      const api = player.getPlayer();
      if (api) {
        return api;
      }
    }
    if (player.player) {
      return player.player;
    }
    const appPlayer = document.querySelector("ytd-app")?.player_;
    if (appPlayer) {
      return appPlayer;
    }
    const globalPlayer = window.ytplayer && window.ytplayer.app && window.ytplayer.app.player_;
    return globalPlayer || null;
  }

  function isTheaterModeActive() {
    const player = state.video && state.video.closest("ytd-player");
    if (!player) {
      return false;
    }
    // Check for theater mode class first (most reliable)
    const playerContainer = document.querySelector("#player-container-outer");
    if (playerContainer) {
      const hasTheaterClass = playerContainer.classList.contains("theater");
      if (hasTheaterClass) {
        state.lastTheaterModeState = true;
        return true;
      }
    }
    // Check player API as fallback
    const playerApi = resolvePlayerApi();
    if (playerApi) {
      try {
        if (typeof playerApi.getSize === "function") {
          const size = playerApi.getSize();
          const isTheater = size === "theater" || size === "THEATER";
          if (isTheater) {
            state.lastTheaterModeState = true;
            return true;
          }
        }
        if (typeof playerApi.isTheaterMode === "function") {
          const isTheater = playerApi.isTheaterMode() === true;
          if (isTheater) {
            state.lastTheaterModeState = true;
            return true;
          }
        }
      } catch (error) {
        console.debug("tutu: theater mode check via API failed", error);
      }
    }
    state.lastTheaterModeState = false;
    return false;
  }

  function enableTheaterMode() {
    if (isTheaterModeActive()) {
      return true;
    }

    const htmlPlayer = state.video && state.video.closest(".html5-video-player");
    if (!htmlPlayer) {
      return false;
    }

    const playerApi = resolvePlayerApi();
    if (playerApi) {
      try {
        // Try setSize method
        if (typeof playerApi.setSize === "function") {
          playerApi.setSize("theater");
          return true;
        }
        // Try toggleTheaterMode if not already in theater mode
        if (typeof playerApi.toggleTheaterMode === "function") {
          if (typeof playerApi.isTheaterMode === "function" && !playerApi.isTheaterMode()) {
            playerApi.toggleTheaterMode();
            return true;
          }
        }
      } catch (error) {
        console.debug("tutu: theater mode via API failed", error);
      }
    }

    // Fallback: click the theater mode button
    const button = htmlPlayer.querySelector(".ytp-size-button");
    if (button) {
      button.click();
      return true;
    }

    // Alternative selector for theater button
    const theaterButton = document.querySelector("button.ytp-button[aria-label*='Theater'], button.ytp-button[title*='Theater'], button.ytp-size-button");
    if (theaterButton) {
      theaterButton.click();
      return true;
    }

    return false;
  }

  function debouncedTheaterModeCheck() {
    if (state.theaterModeCheckTimeoutId != null) {
      clearTimeout(state.theaterModeCheckTimeoutId);
    }
    state.theaterModeCheckTimeoutId = window.setTimeout(() => {
      state.theaterModeCheckTimeoutId = null;
      ensureTheaterMode();
    }, 300);
  }

  function ensureTheaterMode() {
    if (!state.video) {
      return;
    }
    
    // Don't force theater mode if user is in fullscreen
    if (isFullscreenActive()) {
      return;
    }

    // Store previous state before checking
    const previousState = state.lastTheaterModeState;
    
    // Check current state (this updates lastTheaterModeState)
    const currentlyActive = isTheaterModeActive();
    
    // Only enable if not currently active
    // Only toggle if:
    // 1. We haven't checked yet (previousState is null), OR
    // 2. It was previously active and now it's not (theater mode was disabled)
    if (!currentlyActive && (previousState === null || previousState === true)) {
      enableTheaterMode();
    }
  }

  function enterFullscreen() {
    const htmlPlayer = state.video && state.video.closest(".html5-video-player");
    if (!htmlPlayer) {
      return false;
    }

    const playerApi = resolvePlayerApi();
    if (playerApi) {
      try {
        if (typeof playerApi.isFullscreen === "function" && playerApi.isFullscreen()) {
          return true;
        }
        if (typeof playerApi.setFullscreen === "function") {
          playerApi.setFullscreen(true);
          return true;
        }
        if (typeof playerApi.toggleFullscreen === "function") {
          playerApi.toggleFullscreen();
          return true;
        }
        if (typeof playerApi.toggleFullScreenMode === "function") {
          playerApi.toggleFullScreenMode();
          return true;
        }
      } catch (error) {
        console.debug("tutu: fullscreen via API failed", error);
      }
    }

    const button = htmlPlayer.querySelector(".ytp-fullscreen-button");
    if (button) {
      button.click();
      return true;
    }

    const requestTarget = document.documentElement;
    const request =
      requestTarget.requestFullscreen ||
      requestTarget.webkitRequestFullscreen ||
      requestTarget.mozRequestFullScreen ||
      requestTarget.msRequestFullscreen;
    if (typeof request === "function") {
      try {
        request.call(requestTarget);
        return true;
      } catch (error) {
        console.debug("tutu: fullscreen via Fullscreen API failed", error);
      }
    }

    return false;
  }

  function attemptEnterFullscreenWithRetry(retryCount = 0) {
    const success = enterFullscreen();
    if (success) {
      return;
    }
    if (retryCount >= 5) {
      return;
    }
    window.setTimeout(() => attemptEnterFullscreenWithRetry(retryCount + 1), 500);
  }

  function blockInputDuringBreak(event) {
    if (!state.overlayActive && !state.limitOverlayActive) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    event.stopPropagation();
  }

  function handleUserActivity(event) {
    resetInactivityTimer();
    
    // Prime fullscreen permission on first user interaction
    // Browsers require fullscreen to be triggered by a user gesture
    // We prime permission by briefly entering/exiting fullscreen during the first gesture
    if (!state.fullscreenPrimed && event && (event.type === "click" || event.type === "mousedown" || event.type === "touchstart")) {
      // Prime immediately to stay within the gesture event window
      // The browser allows async fullscreen requests initiated during a gesture
      if (!state.fullscreenPrimed) {
        primeFullscreenPermission();
      }
    }
  }

  function initActivityTracking() {
    const options = { passive: true };
    ["mousemove", "mousedown", "keydown", "touchstart", "wheel"].forEach(eventName => {
      document.addEventListener(eventName, handleUserActivity, options);
    });
    
    // Mark fullscreen as primed if user manually enters fullscreen
    // Re-enable theater mode when exiting fullscreen
    const fullscreenEvents = ["fullscreenchange", "webkitfullscreenchange", "mozfullscreenchange", "MSFullscreenChange"];
    fullscreenEvents.forEach(eventName => {
      document.addEventListener(eventName, () => {
        if (isFullscreenActive()) {
          state.fullscreenPrimed = true;
        } else {
          // Re-enable theater mode when exiting fullscreen
          window.setTimeout(() => {
            // Reset state to force check
            state.lastTheaterModeState = null;
            ensureTheaterMode();
          }, 100);
        }
      }, options);
    });
  }

  function initNavigationHooks() {
    window.addEventListener("yt-navigate-finish", () => {
      injectTheaterModeHideStyles();
      injectShortsHideStyles();
      removeShortsElements();
      state.accumulatedMs = loadAccumulatedMs();
      state.playingSince = null;
      applyStoredBreakState();
      ensureDailyStateCurrent();
      attachToVideo(findPrimaryVideo());
      restoreBreakIfNeeded();
      void refreshDailyState(true).then(() => {
        restoreDailyLimitIfNeeded();
        updateTimerDisplay();
      });
      // Delay to ensure player is ready
      window.setTimeout(() => {
        // Reset state to force check
        state.lastTheaterModeState = null;
        ensureTheaterMode();
      }, 500);
      // Remove shorts elements again after content loads
      window.setTimeout(removeShortsElements, 1000);
      window.setTimeout(removeShortsElements, 2000);
    });
  }

  function injectTheaterModeHideStyles() {
    const styleId = "tutu-hide-theater-button";
    if (document.getElementById(styleId)) {
      return;
    }
    
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      .ytp-size-button {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function injectShortsHideStyles() {
    const styleId = "tutu-hide-shorts";
    if (document.getElementById(styleId)) {
      return;
    }
    
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      /* Hide Shorts tab in navigation/guide menu */
      ytd-guide-entry-renderer:has(a[title="Shorts"]),
      ytd-mini-guide-entry-renderer:has(a[title="Shorts"]),
      ytd-guide-entry-renderer a[title="Shorts"],
      ytd-mini-guide-entry-renderer a[title="Shorts"],
      a[title="Shorts"].yt-simple-endpoint,
      
      /* Hide Shorts shelf on homepage */
      ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
      ytd-rich-section-renderer:has([is-shorts]),
      ytd-reel-shelf-renderer,
      
      /* Hide Shorts in search results */
      ytd-reel-shelf-renderer,
      ytd-video-renderer:has(a[href*="/shorts/"]),
      ytd-search ytd-reel-shelf-renderer,
      
      /* Hide Shorts tab on channel pages */
      yt-tab-shape[tab-title="Shorts"],
      tp-yt-paper-tab:has([title="Shorts"]),
      .tab-content:has(a[href*="/shorts"]),
      yt-chip-cloud-chip-renderer:has(yt-formatted-string[title="Shorts"]),
      
      /* Hide Shorts in sidebar/related videos */
      ytd-compact-video-renderer:has(a[href*="/shorts/"]),
      
      /* Hide Shorts in subscription feed */
      ytd-grid-video-renderer:has(a[href*="/shorts/"]),
      ytd-rich-item-renderer:has(a[href*="/shorts/"]),
      
      /* Hide Shorts remix button */
      ytd-reel-video-renderer,
      .ytd-shorts,
      
      /* Hide "Shorts remixing this video" section */
      ytd-reel-shelf-renderer,
      
      /* Hide Shorts in notifications */
      ytd-notification-renderer:has(a[href*="/shorts/"]),
      
      /* Hide Shorts pivot bar item */
      yt-chip-cloud-chip-renderer:has([href*="/shorts"]),
      ytd-feed-filter-chip-bar-renderer yt-chip-cloud-chip-renderer:has(yt-formatted-string[title="Shorts"]),
      
      /* Hide Shorts section headers */
      #title-container:has(a[href*="/shorts"]),
      
      /* Hide entire Shorts page redirect elements */
      ytd-browse[page-subtype="shorts"],
      
      /* Additional Shorts elements */
      [is-shorts],
      ytd-rich-shelf-renderer[is-shorts],
      ytd-rich-section-renderer:has(#rich-shelf-header a[href*="/shorts"])
      {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function removeShortsElements() {
    // Remove Shorts links from guide menu (sidebar)
    const shortsGuideEntries = document.querySelectorAll('ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer');
    shortsGuideEntries.forEach(entry => {
      const link = entry.querySelector('a[title="Shorts"], a[href*="/shorts"]');
      if (link) {
        entry.remove();
      }
    });

    // Remove Shorts shelf on homepage
    const shortsShelves = document.querySelectorAll('ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts]');
    shortsShelves.forEach(shelf => shelf.remove());

    // Remove Shorts from rich sections
    const richSections = document.querySelectorAll('ytd-rich-section-renderer');
    richSections.forEach(section => {
      if (section.querySelector('[is-shorts], ytd-rich-shelf-renderer[is-shorts], a[href*="/shorts"]')) {
        section.remove();
      }
    });

    // Remove individual Shorts videos from feeds
    const shortsVideos = document.querySelectorAll(`
      ytd-video-renderer:has(a[href*="/shorts/"]),
      ytd-compact-video-renderer:has(a[href*="/shorts/"]),
      ytd-grid-video-renderer:has(a[href*="/shorts/"]),
      ytd-rich-item-renderer:has(a[href*="/shorts/"])
    `);
    shortsVideos.forEach(video => video.remove());

    // Remove Shorts tab from channel pages
    const shortsTabs = document.querySelectorAll('yt-tab-shape[tab-title="Shorts"], tp-yt-paper-tab');
    shortsTabs.forEach(tab => {
      if (tab.getAttribute('tab-title') === 'Shorts' || tab.querySelector('[title="Shorts"]')) {
        tab.remove();
      }
    });

    // Remove Shorts filter chips
    const shortsChips = document.querySelectorAll('yt-chip-cloud-chip-renderer');
    shortsChips.forEach(chip => {
      const text = chip.querySelector('yt-formatted-string');
      if (text && text.textContent.trim() === 'Shorts') {
        chip.remove();
      }
    });
  }

  function bootstrap() {
    injectTheaterModeHideStyles();
    injectShortsHideStyles();
    removeShortsElements();
    
    observer.observe(document, { childList: true, subtree: true });
    
    // Observe player container for theater mode changes (only on class changes)
    const observeTheaterMode = () => {
      const playerContainer = document.querySelector("#player-container-outer");
      if (playerContainer) {
        theaterModeObserver.observe(playerContainer, {
          attributes: true,
          attributeFilter: ["class"],
          subtree: false
        });
        // Initialize state
        state.lastTheaterModeState = playerContainer.classList.contains("theater");
      } else {
        // Retry if player container not ready
        window.setTimeout(observeTheaterMode, 500);
      }
    };
    observeTheaterMode();
    
    initActivityTracking();
    initNavigationHooks();
    ["keydown", "keypress", "keyup"].forEach(eventName => {
      document.addEventListener(eventName, blockInputDuringBreak, true);
    });
    attachToVideo(findPrimaryVideo());
    restoreBreakIfNeeded();
    restoreDailyLimitIfNeeded();
    void refreshDailyState(true).then(() => {
      restoreDailyLimitIfNeeded();
      updateTimerDisplay();
    });
    updateGuideDiagnostics();
    startTimerUpdates();
    
    // Initial theater mode setup with delay
    window.setTimeout(() => {
      state.lastTheaterModeState = null;
      ensureTheaterMode();
    }, 1000);
  }

  bootstrap();

  window.addEventListener("beforeunload", () => {
    sendPendingUsageWithBeacon();
    persistUsageBuckets();
    clearPlaybackTicker();
    clearInactivityTimer();
    stopTimerUpdates();
    if (state.activeMeowAudio) {
      state.activeMeowAudio.pause();
      state.activeMeowAudio.currentTime = 0;
      state.activeMeowAudio = null;
    }
    removeTimerDisplay();
    if (state.theaterModeCheckTimeoutId != null) {
      clearTimeout(state.theaterModeCheckTimeoutId);
      state.theaterModeCheckTimeoutId = null;
    }
    if (shortsRemovalTimeoutId != null) {
      clearTimeout(shortsRemovalTimeoutId);
      shortsRemovalTimeoutId = null;
    }
    if (guideDiagnosticsTimeoutId != null) {
      clearTimeout(guideDiagnosticsTimeoutId);
      guideDiagnosticsTimeoutId = null;
    }
    observer.disconnect();
    theaterModeObserver.disconnect();
    ["keydown", "keypress", "keyup"].forEach(eventName => {
      document.removeEventListener(eventName, blockInputDuringBreak, true);
    });
  });

  function applyStoredBreakState() {
    const stored = loadStoredBreakState();
    if (!stored) {
      state.breakDeadline = null;
      state.overlayActive = false;
      state.wasPlayingBeforeBreak = false;
      return;
    }
    state.breakDeadline = stored.breakDeadline;
    state.wasPlayingBeforeBreak = Boolean(stored.wasPlaying);
    state.overlayActive = true;
  }

  function restoreBreakIfNeeded() {
    if (!isScreenTimeActive()) {
      disableScreenTime({ resumePlayback: false });
      return;
    }

    if (!state.overlayActive || !state.breakDeadline) {
      return;
    }

    const remaining = getRemainingBreakMs();
    if (remaining <= 0) {
      finishBreak({ resumePlayback: false });
      return;
    }

    if (!document.getElementById(OVERLAY_ID)) {
      startBreakOverlay({ force: true });
    } else if (state.overlayTimeoutId == null) {
      state.overlayTimeoutId = window.setTimeout(() => finishBreak(), remaining);
    }

    if (state.video) {
      try {
        state.video.pause();
      } catch {
        // ignore pause errors
      }
    }
  }

  function restoreDailyLimitIfNeeded() {
    ensureDailyStateCurrent();
    syncDailyLimitState({ resumePlayback: false });
  }

  function syncDailyLimitState(options = {}) {
    const { resumePlayback = true } = options;
    if (!isScreenTimeActive()) {
      disableScreenTime({ resumePlayback: false });
      return;
    }
    if (state.dailyState.remainingSeconds > 0) {
      closeDailyLimitOverlay({ resumePlayback });
      return;
    }
    if (state.video && !state.limitOverlayActive) {
      triggerDailyLimit();
    }
  }

  function startBreakOverlay(options = {}) {
    const { force = false } = options;
    if (!state.breakDeadline) {
      return;
    }

    const remaining = getRemainingBreakMs();
    if (remaining <= 0) {
      finishBreak({ resumePlayback: false });
      return;
    }

    const existingOverlay = document.getElementById(OVERLAY_ID);
    if (existingOverlay) {
      if (!force) {
        return;
      }
      cleanupOverlay(existingOverlay);
    }

    state.overlayActive = true;

    const overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    applyOverlayShellStyles(overlay);
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.tabIndex = -1;

    const card = createOverlayCard();

    const artwork = createOverlayArtwork();
    if (artwork) {
      card.appendChild(artwork);
    }

    const balance = createBalanceLabel();
    if (balance) {
      card.appendChild(balance);
    }

    const title = document.createElement("h1");
    title.textContent = "look out the window";
    title.style.fontSize = "clamp(2.4rem, 6vw, 4.4rem)";
    title.style.margin = "0";
    title.style.fontFamily = "Georgia, \"Times New Roman\", serif";
    title.style.letterSpacing = "-0.05em";
    title.style.lineHeight = "0.95";

    const message = document.createElement("p");
    message.textContent = "Take a window break for your eyes.";
    message.style.fontSize = "clamp(1.05rem, 2vw, 1.35rem)";
    message.style.maxWidth = "34rem";
    message.style.margin = "0";
    message.style.color = LIGHT_UI_THEME.overlayMutedText;
    message.style.lineHeight = "1.5";

    const dailyInfo = document.createElement("p");
    dailyInfo.textContent = `Time left today: ${formatRemainingMinutes(state.dailyState.remainingSeconds)}`;
    dailyInfo.style.fontSize = "0.96rem";
    dailyInfo.style.color = LIGHT_UI_THEME.overlaySubtleText;
    dailyInfo.style.margin = "0";
    dailyInfo.style.letterSpacing = "0.02em";

    const progressContainer = document.createElement("div");
    progressContainer.style.width = "100%";
    progressContainer.style.maxWidth = "34rem";
    progressContainer.style.height = "1rem";
    progressContainer.style.borderRadius = "999px";
    progressContainer.style.background = "rgba(176, 137, 56, 0.14)";
    progressContainer.style.overflow = "hidden";

    const progressBar = document.createElement("div");
    progressBar.style.width = "0%";
    progressBar.style.height = "100%";
    progressBar.style.background = "linear-gradient(90deg, #f0b63f, #f4d38b)";
    progressBar.style.transition = "width 0.1s linear";

    progressContainer.appendChild(progressBar);
    card.appendChild(title);
    card.appendChild(message);
    card.appendChild(dailyInfo);
    card.appendChild(progressContainer);

    overlay.appendChild(card);

    document.documentElement.appendChild(overlay);

    try {
      overlay.focus({ preventScroll: true });
    } catch {
      // focus might fail in some contexts, safe to ignore
    }

    const updateProgress = () => {
      const remainingNow = getRemainingBreakMs();
      const ratio = Math.min(Math.max(1 - remainingNow / BREAK_DURATION_MS, 0), 1);
      progressBar.style.width = `${ratio * 100}%`;
      if (remainingNow > 0) {
        state.overlayAnimationFrame = requestAnimationFrame(updateProgress);
      }
    };

    state.overlayAnimationFrame = requestAnimationFrame(updateProgress);

    if (state.overlayTimeoutId != null) {
      clearTimeout(state.overlayTimeoutId);
    }
    state.overlayTimeoutId = window.setTimeout(() => finishBreak(), remaining);
  }

  function startDailyLimitOverlay(options = {}) {
    const { force = false } = options;
    const existing = document.getElementById(LIMIT_OVERLAY_ID);
    if (existing) {
      if (!force) {
        return;
      }
      cleanupOverlay(existing);
    }

    const overlay = document.createElement("div");
    overlay.id = LIMIT_OVERLAY_ID;
    applyOverlayShellStyles(overlay);
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.tabIndex = -1;

    const card = createOverlayCard();

    const artwork = createOverlayArtwork();
    if (artwork) {
      card.appendChild(artwork);
    }

    const balance = createBalanceLabel();
    if (balance) {
      card.appendChild(balance);
    }

    const title = document.createElement("h1");
    title.textContent = "YouTube time is used up";
    title.style.fontSize = "clamp(2.2rem, 5vw, 4rem)";
    title.style.margin = "0";
    title.style.fontFamily = "Georgia, \"Times New Roman\", serif";
    title.style.letterSpacing = "-0.05em";
    title.style.lineHeight = "0.98";

    const message = document.createElement("p");
    message.textContent = canPurchaseMoreTime()
      ? "Daily limit reached. Use screen points to unlock more time right now."
      : "Daily limit reached. Wait for the next daily reset.";
    message.style.fontSize = "clamp(1rem, 2vw, 1.2rem)";
    message.style.maxWidth = "34rem";
    message.style.margin = "0";
    message.style.color = LIGHT_UI_THEME.overlayMutedText;
    message.style.lineHeight = "1.5";

    const dailyInfo = document.createElement("p");
    dailyInfo.textContent = `Remaining: ${formatRemainingMinutes(state.dailyState.remainingSeconds)}`;
    dailyInfo.style.fontSize = "0.96rem";
    dailyInfo.style.color = LIGHT_UI_THEME.overlaySubtleText;
    dailyInfo.style.margin = "0";
    dailyInfo.style.letterSpacing = "0.02em";

    card.appendChild(title);
    card.appendChild(message);
    card.appendChild(dailyInfo);

    const purchaseBlock = buildPurchaseControls({
      closeOnSuccess: true,
      statusTarget: dailyInfo
    });
    if (purchaseBlock) {
      card.appendChild(purchaseBlock);
    }

    overlay.appendChild(card);
    document.documentElement.appendChild(overlay);

    try {
      overlay.focus({ preventScroll: true });
    } catch {
      // focus might fail in some contexts, safe to ignore
    }
  }

  function getRemainingBreakMs() {
    if (!state.breakDeadline) {
      return 0;
    }
    return Math.max(0, state.breakDeadline - Date.now());
  }

  function resumeVideoPlayback(video) {
    if (!video || state.overlayActive || state.limitOverlayActive) return;
    const promptId = "tujo-resume-playback";
    const attempt = () => Promise.resolve(video.play());
    const clearPrompt = () => document.getElementById(promptId)?.remove();
    attempt().then(clearPrompt).catch(() => {
      state.playingSince = null;
      if (state.video !== video || state.overlayActive || state.limitOverlayActive ||
          document.getElementById(promptId)) return;
      // Chrome can require a fresh user gesture after a long break. Do not
      // silently leave the player paused or change the user's mute/volume.
      const button = document.createElement("button");
      button.id = promptId;
      button.type = "button";
      button.textContent = "Click to resume YouTube";
      Object.assign(button.style, {
        position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)",
        zIndex: "2147483647", padding: "14px 22px", borderRadius: "24px",
        background: "#fffaf1", color: "#33230e", border: LIGHT_UI_THEME.panelBorder,
        cursor: "pointer", font: "600 16px system-ui"
      });
      button.addEventListener("click", () => {
        if (state.overlayActive || state.limitOverlayActive) return;
        attempt().then(clearPrompt).catch(() => {
          button.textContent = "Press play on the YouTube player";
        });
      });
      document.documentElement.appendChild(button);
    });
  }

  function finishBreak(options = {}) {
    const { resumePlayback = true } = options;
    const overlay = document.getElementById(OVERLAY_ID);
    if (overlay) {
      cleanupOverlay(overlay);
    }

    clearBreakState();
    playRandomMeow();

    state.overlayActive = false;
    state.breakDeadline = null;
    state.accumulatedMs = 0;
    persistAccumulatedMs();
    updateTimerDisplay();

    if (state.dailyState.remainingSeconds <= 0) {
      triggerDailyLimit();
      return;
    }

    const shouldResume = resumePlayback && state.wasPlayingBeforeBreak && state.video;
    const video = state.video;
    state.wasPlayingBeforeBreak = false;

    if (shouldResume) {
      resumeVideoPlayback(video);
    }

    if (state.video) {
      state.playingSince = performance.now();
      resetInactivityTimer();
    }
  }

  function closeDailyLimitOverlay({ resumePlayback = true } = {}) {
    const overlay = document.getElementById(LIMIT_OVERLAY_ID);
    if (overlay) {
      cleanupOverlay(overlay);
    }
    state.limitOverlayActive = false;
    const shouldResume = resumePlayback && state.wasPlayingBeforeLimit && state.video && !state.overlayActive;
    state.wasPlayingBeforeLimit = false;
    if (shouldResume) {
      resumeVideoPlayback(state.video);
      state.playingSince = performance.now();
      resetInactivityTimer();
    }
  }

  function disableScreenTime(options = {}) {
    const { resumePlayback = true } = options;
    const breakOverlay = document.getElementById(OVERLAY_ID);
    if (breakOverlay) {
      cleanupOverlay(breakOverlay);
    }

    const limitOverlay = document.getElementById(LIMIT_OVERLAY_ID);
    if (limitOverlay) {
      cleanupOverlay(limitOverlay);
    }

    clearBreakState();
    state.overlayActive = false;
    state.limitOverlayActive = false;
    state.breakDeadline = null;
    state.accumulatedMs = 0;
    state.dailyUsageRemainderMs = 0;
    persistAccumulatedMs();

    const video = state.video;
    const shouldResume =
      resumePlayback &&
      video &&
      (state.wasPlayingBeforeBreak || state.wasPlayingBeforeLimit || !video.paused);
    state.wasPlayingBeforeBreak = false;
    state.wasPlayingBeforeLimit = false;

    if (shouldResume) {
      resumeVideoPlayback(video);
    }

    if (video) {
      state.playingSince = performance.now();
      clearInactivityTimer();
    }

    updateTimerDisplay();
  }

  function buildPurchaseControls({ closeOnSuccess, statusTarget }) {
    if (!state.dailyState.purchaseTicket || !canPurchaseMoreTime()) {
      return null;
    }

    const wrapper = document.createElement("div");
    wrapper.style.display = "flex";
    wrapper.style.flexDirection = "column";
    wrapper.style.alignItems = "center";
    wrapper.style.gap = "0.75rem";
    wrapper.style.marginTop = "0.5rem";

    const button = document.createElement("button");
    button.type = "button";
    button.textContent =
      `Use ${state.dailyState.purchaseTicket.costPoints} ${state.dailyState.purchaseTicket.pointTypeName} ` +
      `for +${state.dailyState.purchaseTicket.grantedMinutes}m`;
    button.style.border = "none";
    button.style.borderRadius = "999px";
    button.style.padding = "0.95rem 1.5rem";
    button.style.fontSize = "1rem";
    button.style.fontWeight = "700";
    button.style.cursor = "pointer";
    button.style.background = "linear-gradient(135deg, #f0b63f, #f3d487)";
    button.style.color = "#2f1d05";
    button.style.boxShadow = "0 14px 30px rgba(240, 182, 63, 0.24)";

    button.addEventListener("click", async () => {
      if (state.purchaseBusy) {
        return;
      }
      button.disabled = true;
      button.textContent = "Buying...";
      const result = await purchaseMoreTime();
      statusTarget.textContent = result.message;
      if (result.ok) {
        if (closeOnSuccess) {
          closeDailyLimitOverlay({ resumePlayback: true });
        } else {
          button.textContent = `Added time. Break stays on.`;
        }
      } else {
        button.disabled = false;
        button.textContent =
          `Use ${state.dailyState.purchaseTicket.costPoints} ` +
          `${state.dailyState.purchaseTicket.pointTypeName} for +${state.dailyState.purchaseTicket.grantedMinutes}m`;
      }
      updateTimerDisplay();
    });

    const hint = document.createElement("p");
    hint.textContent = "Purchased minutes unlock immediately once the daily cap is reached.";
    hint.style.fontSize = "0.9rem";
    hint.style.color = LIGHT_UI_THEME.overlaySubtleText;
    hint.style.margin = "0";

    wrapper.appendChild(button);
    wrapper.appendChild(hint);
    return wrapper;
  }

  function formatRemainingMinutes(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.ceil((seconds % 3600) / 60);
    if (hours <= 0) {
      return `${minutes}m`;
    }
    if (minutes <= 0) {
      return `${hours}h`;
    }
    return `${hours}h ${minutes}m`;
  }

  function applyOverlayShellStyles(overlay) {
    overlay.style.position = "fixed";
    overlay.style.inset = "0";
    overlay.style.zIndex = "2147483647";
    overlay.style.background = LIGHT_UI_THEME.overlayBackdrop;
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.color = LIGHT_UI_THEME.overlayText;
    overlay.style.fontFamily = "\"Avenir Next\", \"Trebuchet MS\", sans-serif";
    overlay.style.textAlign = "center";
    overlay.style.padding = "1.5rem";
    overlay.style.boxSizing = "border-box";
    overlay.style.pointerEvents = "auto";
  }

  function createOverlayCard() {
    const card = document.createElement("div");
    card.style.width = "min(42rem, 100%)";
    card.style.display = "flex";
    card.style.flexDirection = "column";
    card.style.alignItems = "center";
    card.style.gap = "1rem";
    card.style.padding = "clamp(1.6rem, 4vw, 2.6rem)";
    card.style.borderRadius = "32px";
    card.style.background = LIGHT_UI_THEME.cardBackground;
    card.style.border = LIGHT_UI_THEME.cardBorder;
    card.style.boxShadow = LIGHT_UI_THEME.cardShadow;
    card.style.backdropFilter = "blur(18px)";
    return card;
  }

  function createOverlayArtwork() {
    if (!TUJO_IMAGE_URL) {
      return null;
    }

    const image = document.createElement("img");
    image.src = TUJO_IMAGE_URL;
    image.alt = "Tujo";
    image.style.width = "min(11rem, 34vw)";
    image.style.height = "auto";
    image.style.objectFit = "contain";
    image.style.filter = LIGHT_UI_THEME.imageShadow;
    return image;
  }

  function createBalanceLabel() {
    const balanceText = formatPointBalance();
    if (!balanceText) {
      return null;
    }

    const balance = document.createElement("p");
    balance.textContent = balanceText.toUpperCase();
    balance.style.margin = "0";
    balance.style.fontSize = "0.82rem";
    balance.style.letterSpacing = "0.16em";
    balance.style.fontWeight = "700";
    balance.style.color = LIGHT_UI_THEME.balance;
    return balance;
  }

  function loadStoredBreakState() {
    try {
      const raw = window.sessionStorage.getItem(BREAK_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.breakDeadline !== "number") {
        window.sessionStorage.removeItem(BREAK_STORAGE_KEY);
        return null;
      }
      if (parsed.breakDeadline <= Date.now()) {
        window.sessionStorage.removeItem(BREAK_STORAGE_KEY);
        return null;
      }
      return {
        breakDeadline: parsed.breakDeadline,
        wasPlaying: Boolean(parsed.wasPlaying)
      };
    } catch {
      return null;
    }
  }

  function persistBreakState(data) {
    try {
      window.sessionStorage.setItem(BREAK_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // storage might be unavailable (e.g., private mode)
    }
  }

  function clearBreakState() {
    try {
      window.sessionStorage.removeItem(BREAK_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }

  function loadAccumulatedMs() {
    try {
      const stored = window.sessionStorage.getItem(ACCUMULATED_STORAGE_KEY);
      const parsed = stored != null ? Number(stored) : NaN;
      if (Number.isFinite(parsed) && parsed >= 0) {
        return parsed;
      }
      return 0;
    } catch {
      return 0;
    }
  }

  function persistAccumulatedMs(value) {
    const target = typeof value === "number" ? value : state.accumulatedMs;
    try {
      window.sessionStorage.setItem(ACCUMULATED_STORAGE_KEY, String(Math.max(0, target)));
    } catch {
      // storage might be unavailable (e.g., private mode)
    }
  }

  function getTimeUntilBreak() {
    if (!isScreenTimeActive()) {
      return null;
    }
    if (state.overlayActive || state.limitOverlayActive) {
      return null; // Already in break
    }
    
    if (!state.video || state.video.paused || state.video.ended) {
      return null; // Not playing
    }

    // accumulatedMs already accounts for playback rate
    // Calculate remaining time at normal playback speed
    const remaining = BREAK_INTERVAL_MS - state.accumulatedMs;
    if (remaining <= 0) {
      return 0;
    }
    
    // If video is playing, we need to account for current playback rate
    // Time remaining = remaining accumulated time / current playback rate
    const playbackRate = Math.max(state.video.playbackRate || 1, 0.1);
    return remaining / playbackRate;
  }

  function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  function formatCompactDurationFromSeconds(totalSeconds) {
    const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const seconds = safeSeconds % 60;

    if (hours > 0) {
      return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
    }
    if (minutes > 0) {
      return seconds > 0 && safeSeconds < 600 ? `${minutes}m ${seconds}s` : `${minutes}m`;
    }
    return `${seconds}s`;
  }

  function isCountingPlaybackActive() {
    const video = state.video;
    return Boolean(
      isScreenTimeActive() &&
      video &&
      !video.paused &&
      !video.ended &&
      video.readyState >= 2 &&
      !state.overlayActive &&
      !state.limitOverlayActive,
    );
  }

  function getGuideStatusSummary() {
    if (!isScreenTimeActive()) {
      return { text: "Screen time off", pill: "OFF", tone: "muted" };
    }

    if (state.limitOverlayActive || state.dailyState.remainingSeconds <= 0) {
      return { text: "Daily limit reached", pill: "LIMIT", tone: "warn" };
    }

    if (state.overlayActive) {
      return {
        text: `Eye break live (${formatTime(getRemainingBreakMs())} left)`,
        pill: "BREAK",
        tone: "warn"
      };
    }

    if (isCountingPlaybackActive()) {
      return { text: "Counting now", pill: "COUNTING", tone: "live" };
    }

    if (state.video) {
      if (state.video.ended) {
        return { text: "Video ended", pill: "IDLE", tone: "muted" };
      }
      if (state.video.paused) {
        return { text: "Video paused", pill: "PAUSED", tone: "pending" };
      }
      return { text: "Waiting for playback", pill: "READY", tone: "pending" };
    }

    return { text: "No video detected", pill: "IDLE", tone: "muted" };
  }

  function getTodayUsageSummary() {
    const used = formatCompactDurationFromSeconds(state.dailyState.activeUsedSeconds);
    return `${used} used, ${formatRemainingMinutes(state.dailyState.remainingSeconds)} left`;
  }

  function getNextBreakSummary() {
    if (!isScreenTimeActive()) {
      return "Screen time off";
    }

    if (state.limitOverlayActive || state.dailyState.remainingSeconds <= 0) {
      return "Daily limit active";
    }

    if (state.overlayActive) {
      return `Now (${formatTime(getRemainingBreakMs())} left)`;
    }

    const remainingMs = Math.max(0, BREAK_INTERVAL_MS - state.accumulatedMs);
    const countdown = formatTime(remainingMs);

    if (isCountingPlaybackActive()) {
      return countdown;
    }

    if (state.video) {
      return `${countdown} when playback resumes`;
    }

    return `${countdown} once a video starts`;
  }

  function applyDiagnosticTone(element, tone) {
    if (!element) {
      return;
    }

    switch (tone) {
      case "live":
        element.style.color = "#f0c56a";
        break;
      case "warn":
        element.style.color = "#f6c46f";
        break;
      case "pending":
        element.style.color = LIGHT_UI_THEME.panelMutedText;
        break;
      case "ok":
        element.style.color = "#8dd1a7";
        break;
      default:
        element.style.color = LIGHT_UI_THEME.panelText;
        break;
    }
  }

  function findGuideDiagnosticsMountPoint() {
    return (
      document.querySelector("ytd-app")?.querySelector("ytd-guide-renderer #sections") ||
      document.querySelector("ytd-app")?.querySelector("ytd-guide-renderer")
    );
  }

  function insertGuideDiagnostics(panel, mountPoint) {
    const referenceNode = mountPoint.children[1] || null;
    if (referenceNode) {
      mountPoint.insertBefore(panel, referenceNode);
      return;
    }
    mountPoint.appendChild(panel);
  }

  function createGuideDiagnosticsRow(labelText, key) {
    const row = document.createElement("div");
    row.style.display = "grid";
    row.style.gridTemplateColumns = "78px minmax(0, 1fr)";
    row.style.alignItems = "start";
    row.style.gap = "10px";

    const label = document.createElement("div");
    label.textContent = labelText;
    label.style.fontSize = "11px";
    label.style.letterSpacing = "0.08em";
    label.style.textTransform = "uppercase";
    label.style.color = LIGHT_UI_THEME.panelMutedText;

    const value = document.createElement("div");
    value.dataset.key = key;
    value.style.fontSize = "13px";
    value.style.lineHeight = "1.35";
    value.style.color = LIGHT_UI_THEME.panelText;
    value.style.wordBreak = "break-word";

    row.appendChild(label);
    row.appendChild(value);
    return row;
  }

  function createGuideDiagnosticsCard() {
    const panel = document.createElement("div");
    panel.id = GUIDE_DIAGNOSTICS_ID;
    panel.style.display = "flex";
    panel.style.flexDirection = "column";
    panel.style.gap = "12px";
    panel.style.margin = "12px";
    panel.style.padding = "14px";
    panel.style.borderRadius = "18px";
    panel.style.background = LIGHT_UI_THEME.panelBackground;
    panel.style.border = LIGHT_UI_THEME.panelBorder;
    panel.style.boxShadow = LIGHT_UI_THEME.panelShadow;
    panel.style.boxSizing = "border-box";
    panel.style.color = LIGHT_UI_THEME.panelText;

    const accent = document.createElement("div");
    accent.style.width = "100%";
    accent.style.height = "3px";
    accent.style.borderRadius = "999px";
    accent.style.background = "linear-gradient(90deg, #f0b63f, #f6dfa0)";

    const header = document.createElement("div");
    header.style.display = "flex";
    header.style.alignItems = "center";
    header.style.justifyContent = "space-between";
    header.style.gap = "10px";

    const titleWrap = document.createElement("div");
    titleWrap.style.display = "flex";
    titleWrap.style.flexDirection = "column";
    titleWrap.style.gap = "2px";

    const eyebrow = document.createElement("div");
    eyebrow.textContent = "TuJo Point";
    eyebrow.style.fontSize = "14px";
    eyebrow.style.fontWeight = "700";
    eyebrow.style.color = LIGHT_UI_THEME.panelText;

    const caption = document.createElement("div");
    caption.textContent = "Live screen-time diagnostics";
    caption.style.fontSize = "12px";
    caption.style.color = LIGHT_UI_THEME.panelMutedText;

    titleWrap.appendChild(eyebrow);
    titleWrap.appendChild(caption);

    const pill = document.createElement("div");
    pill.dataset.role = "status-pill";
    pill.style.padding = "5px 9px";
    pill.style.borderRadius = "999px";
    pill.style.border = LIGHT_UI_THEME.pillBorder;
    pill.style.background = LIGHT_UI_THEME.pillBackground;
    pill.style.color = LIGHT_UI_THEME.panelText;
    pill.style.fontSize = "11px";
    pill.style.fontWeight = "700";
    pill.style.letterSpacing = "0.08em";

    header.appendChild(titleWrap);
    header.appendChild(pill);

    const rows = document.createElement("div");
    rows.style.display = "flex";
    rows.style.flexDirection = "column";
    rows.style.gap = "10px";
    rows.appendChild(createGuideDiagnosticsRow("Status", "status"));
    rows.appendChild(createGuideDiagnosticsRow("Today", "today"));
    rows.appendChild(createGuideDiagnosticsRow("Next break", "nextBreak"));
    rows.appendChild(createGuideDiagnosticsRow("Convex", "sync"));

    const button = document.createElement("button");
    button.type = "button";
    button.dataset.role = "timer-toggle";
    button.style.border = LIGHT_UI_THEME.buttonBorder;
    button.style.borderRadius = "999px";
    button.style.padding = "10px 12px";
    button.style.background = LIGHT_UI_THEME.buttonBackground;
    button.style.color = LIGHT_UI_THEME.panelText;
    button.style.fontSize = "12px";
    button.style.fontWeight = "600";
    button.style.cursor = "pointer";
    button.style.textAlign = "left";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      setTimerVisibility(!state.timerVisible);
      updateGuideDiagnostics();
    });

    panel.appendChild(accent);
    panel.appendChild(header);
    panel.appendChild(rows);
    panel.appendChild(button);
    return panel;
  }

  function ensureGuideDiagnosticsCard() {
    const mountPoint = findGuideDiagnosticsMountPoint();
    if (!mountPoint) {
      scheduleGuideDiagnosticsUpdate(1000);
      return null;
    }

    let panel = document.getElementById(GUIDE_DIAGNOSTICS_ID);
    if (!panel) {
      panel = createGuideDiagnosticsCard();
      insertGuideDiagnostics(panel, mountPoint);
      return panel;
    }

    if (panel.parentNode !== mountPoint) {
      insertGuideDiagnostics(panel, mountPoint);
    }

    return panel;
  }

  function updateGuideDiagnostics() {
    const panel = ensureGuideDiagnosticsCard();
    if (!panel) {
      return;
    }

    const status = getGuideStatusSummary();
    const sync = getSyncDiagnostics();

    const pill = panel.querySelector('[data-role="status-pill"]');
    if (pill) {
      pill.textContent = status.pill;
      applyDiagnosticTone(pill, status.tone);
    }

    const statusValue = panel.querySelector('[data-key="status"]');
    const todayValue = panel.querySelector('[data-key="today"]');
    const nextBreakValue = panel.querySelector('[data-key="nextBreak"]');
    const syncValue = panel.querySelector('[data-key="sync"]');
    const toggleButton = panel.querySelector('[data-role="timer-toggle"]');

    if (statusValue) {
      statusValue.textContent = status.text;
      applyDiagnosticTone(statusValue, status.tone);
    }
    if (todayValue) {
      todayValue.textContent = getTodayUsageSummary();
    }
    if (nextBreakValue) {
      nextBreakValue.textContent = getNextBreakSummary();
    }
    if (syncValue) {
      syncValue.textContent = sync.text;
      applyDiagnosticTone(syncValue, sync.tone);
    }
    if (toggleButton) {
      toggleButton.textContent = state.timerVisible ? "Hide floating timer" : "Show floating timer";
      toggleButton.setAttribute("aria-pressed", state.timerVisible ? "true" : "false");
    }
  }

  function updateTimerDisplay() {
    updateGuideDiagnostics();
    if (!state.timerVisible || !isScreenTimeActive()) {
      removeTimerDisplay();
      return;
    }

    const timeUntilBreak = getTimeUntilBreak();
    if (timeUntilBreak === null) {
      removeTimerDisplay();
      return;
    }

    let timerElement = document.getElementById(TIMER_ID);
    if (!timerElement) {
      timerElement = createTimerDisplay();
    }

    const timeText = formatTime(timeUntilBreak);
    const timeSpan = timerElement.querySelector(".tutu-timer-text");
    if (timeSpan) {
      timeSpan.textContent = timeText;
    } else {
      timerElement.textContent = `⏱️ ${timeText}`;
    }
  }

  function createTimerDisplay() {
    const timer = document.createElement("div");
    timer.id = TIMER_ID;
    timer.style.position = "fixed";
    timer.style.bottom = "80px";
    timer.style.left = "20px";
    timer.style.zIndex = "2147483646";
    timer.style.background = LIGHT_UI_THEME.timerBackground;
    timer.style.color = LIGHT_UI_THEME.panelText;
    timer.style.border = LIGHT_UI_THEME.timerBorder;
    timer.style.boxShadow = LIGHT_UI_THEME.timerShadow;
    timer.style.padding = "8px 12px";
    timer.style.borderRadius = "4px";
    timer.style.fontFamily = "Roboto, Arial, sans-serif";
    timer.style.fontSize = "14px";
    timer.style.fontWeight = "500";
    timer.style.pointerEvents = "none";
    timer.style.userSelect = "none";
    timer.style.display = "flex";
    timer.style.alignItems = "center";
    timer.style.gap = "6px";
    
    const icon = document.createElement("span");
    icon.textContent = "⏱️";
    icon.style.fontSize = "16px";
    
    const timeSpan = document.createElement("span");
    timeSpan.className = "tutu-timer-text";
    timeSpan.textContent = "--:--";
    
    timer.appendChild(icon);
    timer.appendChild(timeSpan);
    
    document.body.appendChild(timer);
    return timer;
  }

  function removeTimerDisplay() {
    const timer = document.getElementById(TIMER_ID);
    if (timer) {
      timer.remove();
    }
  }

  function startTimerUpdates() {
    stopTimerUpdates();
    if (!state.timerVisible) {
      return;
    }
    updateTimerDisplay();
    state.timerUpdateIntervalId = window.setInterval(() => {
      updateTimerDisplay();
    }, 1000);
  }

  function stopTimerUpdates() {
    if (state.timerUpdateIntervalId != null) {
      window.clearInterval(state.timerUpdateIntervalId);
      state.timerUpdateIntervalId = null;
    }
  }

  function loadTimerVisibility() {
    try {
      const stored = window.localStorage.getItem(TIMER_VISIBLE_KEY);
      if (stored === null) {
        return true; // Default to visible
      }
      return stored === "true";
    } catch {
      return true;
    }
  }

  function saveTimerVisibility(visible) {
    try {
      window.localStorage.setItem(TIMER_VISIBLE_KEY, String(visible));
    } catch {
      // storage might be unavailable
    }
  }

  function setTimerVisibility(visible) {
    state.timerVisible = visible;
    saveTimerVisibility(visible);
    if (visible) {
      startTimerUpdates();
    } else {
      stopTimerUpdates();
      removeTimerDisplay();
    }
    updateGuideDiagnostics();
  }
})();
