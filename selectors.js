/*
 * selectors.js — pure selector functions for derived task state.
 * No DOM, no localStorage, no side‑effects.
 */

// utils.js provides PRIORITIES, FILTERS, applyFilter, sortTasks, getToday, parseDateLocal, formatDateDisplay
// store.js provides getTaskById (used elsewhere) – not needed here.

/**
 * Returns tasks filtered by the named filter and sorted by the given key.
 * @param {Task[]} tasks
 * @param {string} filterName – key in FILTERS (e.g. "all", "pending", "completed")
 * @param {string} sortKey – "added", "dueDate", "priority"
 * @returns {Task[]}
 */
function selectFilteredTasks(tasks, filterName, sortKey) {
    // FILTERS is defined in utils.js; applyFilter returns a new array.
    const filtered = applyFilter(tasks, filterName);
    return sortTasks(filtered, sortKey);
}

/** Returns all overdue, incomplete tasks (dueDate < today). */
function selectOverdueTasks(tasks) {
    const today = getToday();
    return tasks.filter(t => t.dueDate && !t.completed && parseDateLocal(t.dueDate) < today);
}

/** Returns the next up to 3 upcoming incomplete tasks, sorted by closest due date. */
function selectUpcomingTasks(tasks) {
    const today = getToday();
    return tasks
        .filter(t => t.dueDate && !t.completed && parseDateLocal(t.dueDate) >= today)
        .sort((a, b) => parseDateLocal(a.dueDate) - parseDateLocal(b.dueDate))
        .slice(0, 3);
}

/** Returns statistics used by the KPI bar. */
function selectStats(tasks) {
    const total = tasks.length;
    const pending = tasks.filter(t => !t.completed).length;
    const completed = tasks.filter(t => t.completed).length;
    const overdue = selectOverdueTasks(tasks).length;
    const dueToday = tasks.filter(t => t.dueDate && !t.completed && parseDateLocal(t.dueDate).getTime() === getToday().getTime()).length;
    const streak = computeStreak(tasks);
    return { total, pending, completed, overdue, dueToday, streak };
}

/**
 * Returns a map of day -> highest priority string for tasks due in the given month.
 * Used by the calendar view.
 * @param {Task[]} tasks
 * @param {number} year
 * @param {number} month – 0‑based (Jan = 0)
 * @returns {Object<string,string>} day (1‑based) → priority ('high'|'medium'|'low')
 */
function selectTasksByDate(tasks, year, month) {
    const priorityWeight = { high: 3, medium: 2, low: 1 };
    const map = {};
    tasks.forEach(task => {
        if (!task.completed && task.dueDate) {
            const d = parseDateLocal(task.dueDate);
            if (d.getFullYear() === year && d.getMonth() === month) {
                const day = d.getDate();
                const cur = map[day];
                if (!cur || priorityWeight[task.priority] > priorityWeight[cur]) {
                    map[day] = task.priority;
                }
            }
        }
    });
    return map;
}

/**
 * Returns a date‑string → count map of completed tasks per day.
 * Used by the heatmap view.
 * @param {Task[]} tasks
 * @returns {Object<string,number>}
 */
function selectHeatmapData(tasks) {
    const counts = {};
    tasks.forEach(task => {
        if (task.completed && task.completedAt) {
            counts[task.completedAt] = (counts[task.completedAt] || 0) + 1;
        }
    });
    return counts;
}
