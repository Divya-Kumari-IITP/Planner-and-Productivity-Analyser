
const STORAGE_KEYS = {
    settings: "planner_settings",
    tasks: "planner_tasks",
    sessions: "planner_sessions",
    dailyLogs: "planner_daily_logs"
};

// Save data
function saveData(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;
    } catch(error) {
        console.error('Failed to store data:', error);
        return false;
    }
}

// Load data
function loadData(key, defaultValue = []) {
    try {
        let savedData = localStorage.getItem(key);

        if (!savedData) {
            return defaultValue;
        }

        return JSON.parse(savedData);

    } catch (error) {
        console.error("Error loading data:", error);
        return defaultValue;
    }
}

// Update data
function updateSavedData(key, data) {
    return saveData(key, data);
}

// Delete data
function deleteSavedData(key) {
    localStorage.removeItem(key);
}

// Ensure time is non-negative
function validateTime(time) {
    return Number.isFinite(Number(time)) && Number(time) >= 0;
}

// Managing Settings
function saveSettings(settings) {
    return saveData(STORAGE_KEYS.settings, settings);
}

function getSettings() {
    return loadData(STORAGE_KEYS.settings, {});
}

// Managing Sessions
function saveSession(session) {
    let sessions = loadData(STORAGE_KEYS.sessions);
    sessions.push(session);
    return saveData(STORAGE_KEYS.sessions, sessions);
}

function getSessions() {
    return loadData(STORAGE_KEYS.sessions);
}

// Managing Daily Logs
function saveDailyLog(log) {
    let logs = loadData(STORAGE_KEYS.dailyLogs);
    logs.push(log);
    return saveData(STORAGE_KEYS.dailyLogs, logs);
}

function getDailyLogs() {
    return loadData(STORAGE_KEYS.dailyLogs);
}

// Updating session data
function updateSession(id, updatedData) {
    let sessions = getSessions();

    let updatedSessions = sessions.map((session) =>
        session.id === id
            ? { ...session, ...updatedData }
            : session
    );

    return saveData(STORAGE_KEYS.sessions, updatedSessions);
}

// Deleting a session
function deleteSession(id) {
    let sessions = getSessions();

    let updatedSessions = sessions.filter(
        (session) => session.id !== id
    );

    return saveData(STORAGE_KEYS.sessions, updatedSessions);
}

// Updating daily log data
function updateDailyLog(id, updatedData) {
    let logs = getDailyLogs();

    let updatedLogs = logs.map((log) =>
        log.date === id
            ? { ...log, ...updatedData }
            : log
    );

    return saveData(STORAGE_KEYS.dailyLogs, updatedLogs);
}

// Deleting a daily log
function deleteDailyLog(id) {
    let logs = getDailyLogs();

    let updatedLogs = logs.filter((log) => log.date !== id);

    return saveData(STORAGE_KEYS.dailyLogs, updatedLogs);
}