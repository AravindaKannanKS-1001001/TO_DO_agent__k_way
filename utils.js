/**
 * utils.js — Pure utility functions: dates and filtering.
 *
 * No DOM access. No state. No side effects.
 * Every function here takes plain values and returns plain values.
 */

// ── Constants ────────────────────────────────────────────────────

/** Valid priority values. Single source of truth across all modules. */
const PRIORITIES = ["low", "medium", "high"];

/**
 * Filter predicates keyed by name.
 * Keys match the `data-filter` attributes on filter buttons in HTML.
 * Adding a new filter = one entry here + one button in HTML.
 *
 * @type {Object.<string, function(task): boolean>}
 */
const FILTERS = {
    all:       ()     => true,
    completed: (task) => task.completed,
    pending:   (task) => !task.completed,
};

// ── Date Utilities ───────────────────────────────────────────────

/**
 * Parses a "YYYY-MM-DD" string into a Date at local midnight.
 *
 * WHY NOT `new Date(str)`?
 * The spec treats ISO date-only strings as UTC midnight. But `new Date()`
 * returns local time. In UTC-5, `new Date("2025-08-14")` = Aug 13 19:00
 * local — so comparing it against today's local Date shifts the overdue
 * boundary by up to a full day in negative-UTC-offset timezones.
 *
 * Constructing with (year, month, day) arguments always uses local time.
 *
 * @param   {string} dateStr — "YYYY-MM-DD"
 * @returns {Date}
 */
function parseDateLocal(dateStr) {
    const [year, month, day] = dateStr.split("-").map(Number);
    return new Date(year, month - 1, day); // month is 0-indexed
}

/**
 * Returns a Date at local midnight today — the correct baseline for
 * overdue / upcoming comparisons.
 *
 * @returns {Date}
 */
function getToday() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Formats a "YYYY-MM-DD" string as a human-readable label, e.g. "Aug 14, 2025".
 * Display only — storage always stays "YYYY-MM-DD".
 *
 * @param   {string} dateStr — "YYYY-MM-DD"
 * @returns {string}
 */
function formatDateDisplay(dateStr) {
    return parseDateLocal(dateStr).toLocaleDateString(undefined, {
        month: "short",
        day:   "numeric",
        year:  "numeric",
    });
}

// ── Task Derivations ─────────────────────────────────────────────

/**
 * Filters a task array by the named predicate. Returns a new array of
 * task objects — callers that need IDs for DOM ops should use the task's
 * own `.id` field rather than an array position.
 *
 * @param   {Task[]} tasks
 * @param   {string} filterName — key in FILTERS
 * @returns {Task[]}
 */
function applyFilter(tasks, filterName) {
    const predicate = FILTERS[filterName] ?? FILTERS.all;
    return tasks.filter(predicate);
}

/**
 * Returns all incomplete tasks whose due date is strictly before today,
 * sorted oldest-first.
 *
 * @param   {Task[]} tasks
 * @returns {Task[]}
 */
function getOverdueTasks(tasks) {
    const today = getToday();
    return tasks
        .filter((t) => t.dueDate && !t.completed && parseDateLocal(t.dueDate) < today)
        .sort((a, b) => parseDateLocal(a.dueDate) - parseDateLocal(b.dueDate));
}

/**
 * Returns the 3 nearest incomplete tasks due today or later, sorted
 * soonest-first.
 *
 * @param   {Task[]} tasks
 * @returns {Task[]}
 */
function getUpcomingTasks(tasks) {
    const today = getToday();
    return tasks
        .filter((t) => t.dueDate && !t.completed && parseDateLocal(t.dueDate) >= today)
        .sort((a, b) => parseDateLocal(a.dueDate) - parseDateLocal(b.dueDate))
        .slice(0, 3);
}

// ── Sprint 2 Utilities ────────────────────────────────────────────

/**
 * Returns incomplete tasks due exactly today (neither overdue nor future).
 *
 * @param   {Task[]} tasks
 * @returns {Task[]}
 */
function getDueTodayTasks(tasks) {
    const today = getToday().getTime();
    return tasks.filter(
        (t) => t.dueDate && !t.completed && parseDateLocal(t.dueDate).getTime() === today
    );
}

/**
 * Counts consecutive days going backwards from today on which at least
 * one task was completed. Uses the `completedAt` field added in Sprint 1.
 *
 * @param   {Task[]} tasks
 * @returns {number}
 */
function computeStreak(tasks) {
    const completedDates = new Set(
        tasks.filter((t) => t.completed && t.completedAt).map((t) => t.completedAt)
    );

    let streak = 0;
    const cursor = new Date(getToday());

    // Walk backwards day-by-day from today
    while (true) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, "0");
        const d = String(cursor.getDate()).padStart(2, "0");
        const key = `${y}-${m}-${d}`;

        if (completedDates.has(key)) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
        } else {
            break;
        }
    }
    return streak;
}

/**
 * Returns a sorted copy of `tasks` without mutating the original array.
 *
 * Sort keys:
 *   "added"    — insertion order (default, stable)
 *   "dueDate"  — soonest first; tasks with no due date go last
 *   "priority" — high → medium → low
 *
 * @param   {Task[]} tasks
 * @param   {string} sortKey
 * @returns {Task[]}
 */
function sortTasks(tasks, sortKey) {
    const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
    const arr = [...tasks]; // copy — never mutate the store

    switch (sortKey) {
        case "dueDate":
            return arr.sort((a, b) => {
                if (!a.dueDate && !b.dueDate) return 0;
                if (!a.dueDate) return 1;  // no date → send to bottom
                if (!b.dueDate) return -1;
                return parseDateLocal(a.dueDate) - parseDateLocal(b.dueDate);
            });

        case "priority":
            return arr.sort(
                (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
            );

        case "added":
        default:
            return arr; // already in insertion order
    }
}