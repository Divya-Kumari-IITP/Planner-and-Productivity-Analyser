(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let supabase = window.supabaseClient || null;
  const DRAFT_KEY = "focusspace-active-timer-v1";
  const LOCAL_SESSIONS_KEY = "focusspace-local-study-sessions-v1";
  const MAX_SESSION_MINUTES = 180;

  const elements = {
    appView: $("app-view"),
    connectionNotice: $("connection-notice"),
    subjectInput: $("subject-input"),
    durationInput: $("duration-input"),
    notesInput: $("notes-input"),
    timerDisplay: $("timer-display"),
    timerCaption: $("timer-caption"),
    timerFace: $("timer-face"),
    timerStatus: $("timer-status"),
    timerMessage: $("timer-message"),
    startButton: $("start-button"),
    pauseButton: $("pause-button"),
    resumeButton: $("resume-button"),
    finishButton: $("finish-button"),
    resetButton: $("reset-button"),
    todayLabel: $("today-label"),
    todayFocus: $("today-focus"),
    weekSessions: $("week-sessions"),
    totalFocus: $("total-focus"),
    weekChart: $("week-chart"),
    sessionHistory: $("session-history"),
    historyCount: $("history-count"),
    toast: $("toast")
  };

  let currentUser = null;
  let timer = createIdleTimer();
  let tickHandle = null;
  let toastHandle = null;
  let isSavingSession = false;
  let sessionCache = [];
  let authSubscription = null;

  function createIdleTimer() {
    return {
      status: "idle",
      subject: "General study",
      notes: "",
      targetSeconds: 25 * 60,
      elapsedSeconds: 0,
      startedAt: null,
      runningSince: null,
      ownerId: null
    };
  }

  function showToast(message, isError = false) {
    elements.toast.textContent = message;
    elements.toast.classList.toggle("error", isError);
    elements.toast.classList.add("show");
    window.clearTimeout(toastHandle);
    toastHandle = window.setTimeout(() => elements.toast.classList.remove("show"), 3500);
  }

  function setConnectionNotice(message, mode = "local") {
    elements.connectionNotice.textContent = message;
    elements.connectionNotice.className = `connection-notice ${mode}`;
  }

  function showWorkspace(user) {
    currentUser = user || null;
    elements.appView.hidden = false;
    elements.todayLabel.textContent = new Intl.DateTimeFormat(undefined, {
      weekday: "short", month: "short", day: "numeric"
    }).format(new Date());
    if (currentUser) {
      setConnectionNotice("Connected to your dashboard account. Completed study sessions are saved to your Supabase database.", "connected");
    } else {
      setConnectionNotice("Preview mode: the timer works without signing in. Sessions are saved in this browser only. Connect your main dashboard account to save them to Supabase.", "local");
    }
  }

  function getLocalDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatClock(totalSeconds) {
    const safeSeconds = Math.max(0, Math.floor(totalSeconds));
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function formatDuration(totalSeconds) {
    const minutes = Math.max(0, Math.floor(totalSeconds / 60));
    if (minutes < 1) return "Less than 1 min";
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    if (hours === 0) return `${minutes} min`;
    if (remainingMinutes === 0) return `${hours} hr`;
    return `${hours} hr ${remainingMinutes} min`;
  }

  function getElapsedSeconds() {
    if (timer.status !== "running" || !timer.runningSince) {
      return Math.min(timer.elapsedSeconds, timer.targetSeconds);
    }
    const liveSeconds = Math.floor((Date.now() - timer.runningSince) / 1000);
    return Math.min(timer.elapsedSeconds + Math.max(0, liveSeconds), timer.targetSeconds);
  }

  function getDraftOwner() {
    return currentUser ? currentUser.id : "local-preview";
  }

  function saveDraft() {
    if (timer.status === "idle") return;
    const draft = { ...timer, userId: timer.ownerId || getDraftOwner() };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (error) {
      console.warn("The active timer could not be saved in this browser.", error);
    }
  }

  function clearSavedDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (error) { console.warn(error); }
  }

  function restoreDraft() {
    try {
      const rawDraft = localStorage.getItem(DRAFT_KEY);
      if (!rawDraft) return;
      const draft = JSON.parse(rawDraft);
      if (!draft || draft.userId !== getDraftOwner() || !["running", "paused"].includes(draft.status)) return;

      timer = {
        status: draft.status,
        subject: String(draft.subject || "General study").slice(0, 120),
        notes: String(draft.notes || "").slice(0, 500),
        targetSeconds: Math.max(60, Math.min(Number(draft.targetSeconds) || 1500, MAX_SESSION_MINUTES * 60)),
        elapsedSeconds: Math.max(0, Number(draft.elapsedSeconds) || 0),
        startedAt: draft.startedAt || new Date().toISOString(),
        runningSince: draft.status === "running" ? (Number(draft.runningSince) || Date.now()) : null,
        ownerId: draft.ownerId || draft.userId
      };
      elements.subjectInput.value = timer.subject;
      elements.notesInput.value = timer.notes;
      elements.durationInput.value = String(Math.round(timer.targetSeconds / 60));

      if (timer.status === "running" && getElapsedSeconds() >= timer.targetSeconds) {
        void saveCompletedSession(true);
      } else if (timer.status === "running") {
        startTicking();
        elements.timerMessage.textContent = "Your timer was restored. Keep going — you're doing fine.";
      } else {
        elements.timerMessage.textContent = "Your paused session is here when you're ready to continue.";
      }
      renderTimer();
    } catch (error) {
      console.warn("Could not restore the previous timer draft.", error);
      clearSavedDraft();
    }
  }

  function renderTimer() {
    const elapsed = getElapsedSeconds();
    const remaining = Math.max(0, timer.targetSeconds - elapsed);
    const progress = timer.targetSeconds > 0 ? (elapsed / timer.targetSeconds) * 360 : 0;

    elements.timerDisplay.textContent = formatClock(remaining);
    elements.timerFace.style.setProperty("--progress", `${progress}deg`);
    elements.timerFace.setAttribute("aria-label", `${formatClock(remaining)} remaining`);

    const statusLabels = { idle: "Ready", running: "In focus", paused: "Paused", saving: "Saving" };
    elements.timerStatus.textContent = statusLabels[timer.status] || "Ready";
    elements.timerStatus.className = `status-pill ${timer.status === "idle" ? "" : timer.status}`.trim();
    elements.timerCaption.textContent = timer.status === "paused" ? "TAKE YOUR TIME" : timer.status === "idle" ? "TIME TO FOCUS" : "YOU'RE DOING GREAT";

    const isIdle = timer.status === "idle";
    const isRunning = timer.status === "running";
    const isPaused = timer.status === "paused";
    elements.startButton.hidden = !isIdle;
    elements.pauseButton.hidden = !isRunning;
    elements.resumeButton.hidden = !isPaused;
    elements.finishButton.hidden = isIdle;
    elements.resetButton.hidden = isIdle;
    elements.finishButton.disabled = timer.status === "saving";
    elements.pauseButton.disabled = timer.status === "saving";
    elements.resumeButton.disabled = timer.status === "saving";
    elements.subjectInput.disabled = !isIdle;
    elements.durationInput.disabled = !isIdle;
    elements.notesInput.disabled = !isIdle;
  }

  function startTicking() {
    stopTicking();
    tickHandle = window.setInterval(() => {
      renderTimer();
      if (getElapsedSeconds() >= timer.targetSeconds) void saveCompletedSession(true);
    }, 250);
  }

  function stopTicking() {
    if (tickHandle) window.clearInterval(tickHandle);
    tickHandle = null;
  }

  function startTimer() {
    const subject = elements.subjectInput.value.trim() || "General study";
    const minutes = Number(elements.durationInput.value);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_SESSION_MINUTES) {
      showToast(`Choose a session length from 1 to ${MAX_SESSION_MINUTES} minutes.`, true);
      elements.durationInput.focus();
      return;
    }

    timer = {
      status: "running",
      subject,
      notes: elements.notesInput.value.trim(),
      targetSeconds: minutes * 60,
      elapsedSeconds: 0,
      startedAt: new Date().toISOString(),
      runningSince: Date.now(),
      ownerId: getDraftOwner()
    };
    saveDraft();
    elements.timerMessage.textContent = "Your session is underway. Give this one thing your attention.";
    renderTimer();
    startTicking();
  }

  function pauseTimer() {
    if (timer.status !== "running") return;
    timer.elapsedSeconds = getElapsedSeconds();
    timer.runningSince = null;
    timer.status = "paused";
    stopTicking();
    saveDraft();
    elements.timerMessage.textContent = "Paused. Take a short break, then come back when you're ready.";
    renderTimer();
  }

  function resumeTimer() {
    if (timer.status !== "paused") return;
    timer.runningSince = Date.now();
    timer.status = "running";
    saveDraft();
    elements.timerMessage.textContent = "Welcome back. Your session is running again.";
    renderTimer();
    startTicking();
  }

  function readLocalSessions() {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_SESSIONS_KEY) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      console.warn("Could not read locally saved study sessions.", error);
      return [];
    }
  }

  function writeLocalSessions(sessions) {
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(sessions));
  }

  async function saveCompletedSession(isAutomatic = false) {
    if (isSavingSession) return;
    const elapsedSeconds = Math.floor(getElapsedSeconds());
    if (elapsedSeconds < 1) {
      showToast("Let the timer run for a few seconds before saving a session.", true);
      return;
    }

    isSavingSession = true;
    stopTicking();
    timer.elapsedSeconds = elapsedSeconds;
    timer.runningSince = null;
    timer.status = "saving";
    renderTimer();

    const record = {
      subject: timer.subject,
      notes: timer.notes || null,
      started_at: timer.startedAt,
      ended_at: new Date().toISOString(),
      duration_seconds: Math.min(elapsedSeconds, timer.targetSeconds)
    };

    try {
      if (currentUser && supabase && timer.ownerId === currentUser.id) {
        const { error } = await supabase.from("study_sessions").insert({
          ...record,
          user_id: currentUser.id
        });
        if (error) throw error;
        await loadStudySessions();
      } else {
        const localRecord = {
          ...record,
          id: `local-${Date.now()}-${Math.random().toString(16).slice(2)}`
        };
        const localSessions = readLocalSessions();
        localSessions.unshift(localRecord);
        writeLocalSessions(localSessions);
        sessionCache = localSessions;
        renderStatsAndHistory();
      }

      const savedSubject = timer.subject;
      const savedDuration = record.duration_seconds;
      timer = createIdleTimer();
      clearSavedDraft();
      elements.subjectInput.value = "General study";
      elements.notesInput.value = "";
      elements.durationInput.value = "25";
      renderTimer();
      elements.timerMessage.textContent = isAutomatic
        ? "Session complete. Nice work — your study time has been saved."
        : "Session saved. Take a moment before moving on to the next thing.";
      showToast(`Saved: ${savedSubject} · ${formatDuration(savedDuration)}`);
    } catch (error) {
      console.error("Could not save the study session:", error);
      timer.status = "paused";
      timer.elapsedSeconds = elapsedSeconds;
      timer.runningSince = null;
      saveDraft();
      renderTimer();
      elements.timerMessage.textContent = "The session is still here, but it couldn't be saved. Check your connection and try Finish & save again.";
      showToast(error.message || "Could not save your session. Please try again.", true);
    } finally {
      isSavingSession = false;
    }
  }

  function resetTimer() {
    if (timer.status === "idle") return;
    const hasElapsed = getElapsedSeconds() > 0;
    const prompt = hasElapsed
      ? "Reset this session? The time so far will not be added to your study history."
      : "Reset this timer?";
    if (!window.confirm(prompt)) return;
    stopTicking();
    timer = createIdleTimer();
    clearSavedDraft();
    elements.timerMessage.textContent = "Timer reset. Set up your next session whenever you're ready.";
    renderTimer();
  }

  async function loadStudySessions() {
    if (currentUser && supabase) {
      elements.sessionHistory.innerHTML = '<div class="empty-state"><strong>Loading your sessions…</strong></div>';
      const { data, error } = await supabase
        .from("study_sessions")
        .select("id, subject, notes, started_at, ended_at, duration_seconds")
        .eq("user_id", currentUser.id)
        .order("started_at", { ascending: false })
        .limit(5000);

      if (error) {
        console.error("Could not load study sessions:", error);
        showToast(error.message || "Could not load study history.", true);
        sessionCache = [];
      } else {
        sessionCache = data || [];
      }
    } else {
      sessionCache = readLocalSessions();
    }
    renderStatsAndHistory();
  }

  function renderStatsAndHistory() {
    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - 6);
    const startOfWeekKey = getLocalDateKey(startOfWeek);

    let todaySeconds = 0;
    let weekCount = 0;
    let allSeconds = 0;
    const dailyTotals = new Map();

    sessionCache.forEach((session) => {
      const started = new Date(session.started_at);
      const dayKey = getLocalDateKey(started);
      const duration = Number(session.duration_seconds) || 0;
      allSeconds += duration;
      if (dayKey === todayKey) todaySeconds += duration;
      if (dayKey >= startOfWeekKey && dayKey <= todayKey) {
        weekCount += 1;
        dailyTotals.set(dayKey, (dailyTotals.get(dayKey) || 0) + duration);
      }
    });

    elements.todayFocus.textContent = formatDuration(todaySeconds);
    elements.weekSessions.textContent = String(weekCount);
    elements.totalFocus.textContent = formatDuration(allSeconds);
    renderWeekChart(dailyTotals, now);
    renderHistory(sessionCache.slice(0, 12));
    elements.historyCount.textContent = `${sessionCache.length} ${sessionCache.length === 1 ? "session" : "sessions"}`;
  }

  function renderWeekChart(dailyTotals, today) {
    const days = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(today);
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - offset);
      days.push(day);
    }
    const values = days.map((day) => dailyTotals.get(getLocalDateKey(day)) || 0);
    const highest = Math.max(...values, 60);
    elements.weekChart.innerHTML = days.map((day, index) => {
      const height = values[index] > 0 ? Math.max(8, (values[index] / highest) * 100) : 4;
      const label = new Intl.DateTimeFormat(undefined, { weekday: "narrow" }).format(day);
      const accessibleValue = formatDuration(values[index]);
      return `<div class="chart-day" title="${escapeHtml(accessibleValue)} on ${escapeHtml(day.toDateString())}">
        <div class="chart-bar-track"><div class="chart-bar" style="height:${height}%"></div></div>
        <span>${escapeHtml(label)}</span>
      </div>`;
    }).join("");
  }

  function renderHistory(sessions) {
    if (!sessions.length) {
      elements.sessionHistory.innerHTML = '<div class="empty-state"><span class="empty-state-icon">✧</span><strong>No sessions yet</strong><p>Your completed study sessions will appear here. Start with a short one.</p></div>';
      return;
    }

    elements.sessionHistory.innerHTML = sessions.map((session) => {
      const date = new Date(session.started_at);
      const dateText = new Intl.DateTimeFormat(undefined, {
        month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
      }).format(date);
      return `<article class="history-item">
        <div class="history-main">
          <span class="history-dot" aria-hidden="true"></span>
          <div class="history-title"><strong>${escapeHtml(session.subject)}</strong><small>${escapeHtml(dateText)}${session.notes ? ` · ${escapeHtml(session.notes)}` : ""}</small></div>
        </div>
        <span class="history-duration">${escapeHtml(formatDuration(Number(session.duration_seconds) || 0))}</span>
        <button class="delete-session" type="button" data-delete-id="${escapeHtml(session.id)}" aria-label="Delete session for ${escapeHtml(session.subject)}">Delete</button>
      </article>`;
    }).join("");
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[character]);
  }

  async function deleteSession(sessionId) {
    const session = sessionCache.find((item) => item.id === sessionId);
    if (!session) return;
    if (!window.confirm(`Delete the study session “${session.subject}”? This cannot be undone.`)) return;

    if (currentUser && supabase && !String(sessionId).startsWith("local-")) {
      const { error } = await supabase
        .from("study_sessions")
        .delete()
        .eq("id", sessionId)
        .eq("user_id", currentUser.id);
      if (error) {
        console.error("Could not delete the session:", error);
        showToast(error.message || "Could not delete this session.", true);
        return;
      }
    } else {
      const remaining = readLocalSessions().filter((item) => item.id !== sessionId);
      writeLocalSessions(remaining);
    }

    sessionCache = sessionCache.filter((item) => item.id !== sessionId);
    renderStatsAndHistory();
    showToast("Study session deleted.");
  }

  async function connectDashboardSession() {
    supabase = window.supabaseClient || supabase;
    if (!window.supabaseReady || !supabase || !supabase.auth) {
      currentUser = null;
      showWorkspace(null);
      await loadStudySessions();
      return;
    }

    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const user = data && data.session ? data.session.user : null;

      if (user) {
        const isNewUser = !currentUser || currentUser.id !== user.id;
        currentUser = user;
        showWorkspace(user);
        await loadStudySessions();
        // Do not replace a timer that was already started in local preview mode.
        if (timer.status === "idle") restoreDraft();
        if (isNewUser) renderTimer();
      } else {
        currentUser = null;
        showWorkspace(null);
        await loadStudySessions();
      }
    } catch (error) {
      console.warn("Could not read the dashboard session. Local timer mode will remain available.", error);
      currentUser = null;
      showWorkspace(null);
      setConnectionNotice("Local preview mode is active. The timer works, but cloud saving could not be connected. Check your dashboard setup when ready.", "local");
      await loadStudySessions();
    }

    if (!authSubscription && supabase.auth && typeof supabase.auth.onAuthStateChange === "function") {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        window.setTimeout(async () => {
          const nextUser = session && session.user ? session.user : null;
          if (nextUser) {
            const changed = !currentUser || currentUser.id !== nextUser.id;
            currentUser = nextUser;
            showWorkspace(nextUser);
            if (changed) {
              await loadStudySessions();
              if (timer.status === "idle") restoreDraft();
              renderTimer();
            }
          } else if (event === "SIGNED_OUT") {
            if (timer.status === "running") pauseTimer();
            currentUser = null;
            showWorkspace(null);
            await loadStudySessions();
          }
        }, 0);
      });
      authSubscription = data && data.subscription ? data.subscription : null;
    }
  }

  function wireEvents() {
    elements.startButton.addEventListener("click", startTimer);
    elements.pauseButton.addEventListener("click", pauseTimer);
    elements.resumeButton.addEventListener("click", resumeTimer);
    elements.finishButton.addEventListener("click", () => void saveCompletedSession(false));
    elements.resetButton.addEventListener("click", resetTimer);
    elements.sessionHistory.addEventListener("click", (event) => {
      const button = event.target.closest("[data-delete-id]");
      if (button) void deleteSession(button.dataset.deleteId);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && timer.status === "running") renderTimer();
    });
    window.addEventListener("beforeunload", () => {
      if (timer.status === "running") {
        timer.elapsedSeconds = getElapsedSeconds();
        timer.runningSince = Date.now();
        saveDraft();
      }
      if (authSubscription && typeof authSubscription.unsubscribe === "function") authSubscription.unsubscribe();
    });
  }

  async function startApp() {
    // Show and wire the timer first. Supabase loads separately and is optional
    // for local use, so the first paint never depends on a network request.
    wireEvents();
    renderTimer();
    showWorkspace(null);
    await loadStudySessions();
    restoreDraft();

    window.addEventListener("focusspace:supabase-ready", () => {
      void connectDashboardSession();
    }, { once: true });

    // Also handle the case where the dashboard supplied a client before this page loaded.
    if (window.supabaseReady && window.supabaseClient) {
      await connectDashboardSession();
    }
  }

  void startApp();
})();
