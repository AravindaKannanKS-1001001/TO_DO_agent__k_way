/**
 * ui.js — All DOM interaction: rendering, event handling, filter state.
 *
 * Reads from `tasks` (owned by store.js) and calls store operations
 * (addTask, toggleTask, deleteTask, saveEdit) to mutate state.
 * Pure view helpers (formatDateDisplay, applyFilter, etc.) come from utils.js.
 *
 * Depends on: utils.js, store.js
 */

// ── DOM References ───────────────────────────────────────────────

const taskInput          = document.getElementById("taskInput");
const prioritySelect     = document.getElementById("prioritySelect");
const dueDateInput       = document.getElementById("dueDateInput");
const addTaskBtn         = document.getElementById("addTaskBtn");
const taskList           = document.getElementById("taskList");
const overdueList        = document.getElementById("overdueList");
const upcomingList       = document.getElementById("upcomingList");
const filterButtons      = document.querySelectorAll(".filter-btn");
const sortSelect         = document.getElementById("sortSelect");
const clearCompletedBtn  = document.getElementById("clearCompletedBtn");
const statsBar           = document.getElementById("statsBar");

// ── Filter UI State ──────────────────────────────────────────────

/**
 * The active filter name. Lives in ui.js because it is purely a
 * display concern — it never affects what is stored.
 */
let activeFilter = "all";

/** Active sort key. Changed via the sort <select>. */
let activeSortKey = "added";

/**
 * Updates activeFilter, syncs the button highlight, and re-renders.
 *
 * @param {string} filter — key in FILTERS (utils.js)
 */
function setFilter(filter) {
    if (!(filter in FILTERS)) return;
    activeFilter = filter;
    updateFilterButtons();
    renderStats();
    renderTaskList();
    renderOverdue();
    renderUpcoming();
    updateFilterButtons();
    if (typeof renderCalendar === "function") renderCalendar();
    if (typeof renderHeatmap  === "function") renderHeatmap();
    // Emit filter change event for any listeners (e.g., store observers)
    emit('filterChanged', filter);
}

/**
 * Toggles `.is-active` on filter buttons to reflect activeFilter.
 * Also updates count badges on each button.
 * Called on init (before first render) and on every filter change.
 */
function updateFilterButtons() {
    const tasks = getTasks();
    const counts = {
        all:       tasks.length,
        pending:   tasks.filter((t) => !t.completed).length,
        completed: tasks.filter((t) =>  t.completed).length,
    };

    filterButtons.forEach((btn) => {
        const key = btn.dataset.filter;
        btn.classList.toggle("is-active", key === activeFilter);

        // Build label: "Pending (5)" — update text content every render
        const label = key.charAt(0).toUpperCase() + key.slice(1);
        btn.textContent = `${label} (${counts[key] ?? 0})`;
    });
}

// ── Rendering — Element Builders ─────────────────────────────────

/**
 * Builds the left-side info block: priority badge + task text + due date chip.
 * Shared by all three render paths so there is no duplicated markup.
 *
 * @param   {Task}    task
 * @param   {boolean} [isOverdue=false] — adds .is-overdue to the date chip
 * @returns {HTMLDivElement}
 */
function createTaskInfo(task, isOverdue = false) {
    const info = document.createElement("div");
    info.classList.add("task-info");

    // Priority badge — colour and capitalisation handled entirely by CSS
    const badge = document.createElement("span");
    badge.classList.add("priority-badge", `priority-${task.priority}`);
    badge.textContent = task.priority;

    // Task text
    const textSpan = document.createElement("span");
    textSpan.classList.add("task-text");
    textSpan.textContent = task.text; // textContent prevents XSS
    if (task.completed) textSpan.classList.add("completed");

    info.appendChild(badge);
    info.appendChild(textSpan);

    // Due Today chip — shown when the task is due exactly today and not overdue
    const today = getToday().getTime();
    if (task.dueDate && !task.completed && parseDateLocal(task.dueDate).getTime() === today) {
        const todayChip = document.createElement("span");
        todayChip.classList.add("due-chip", "is-today");
        todayChip.textContent = "Due Today";
        info.appendChild(todayChip);
    } else if (task.dueDate) {
        // Regular due date chip (shown for overdue or future tasks)
        const chip = document.createElement("span");
        chip.classList.add("due-chip");
        if (isOverdue) chip.classList.add("is-overdue");
        chip.textContent = formatDateDisplay(task.dueDate);
        info.appendChild(chip);
    }

    return info;
}

/**
 * Builds the right-side actions: toggle ✔, edit ✎, delete ✖.
 * Binds each button to its store operation via the task's stable ID —
 * not by array index, so buttons stay correct across filter changes,
 * sorts, and deletions.
 *
 * @param   {string} id — task.id
 * @returns {HTMLDivElement}
 */
function createTaskActions(id) {
    const actions = document.createElement("div");
    actions.classList.add("task-actions");

    const toggleBtn = document.createElement("button");
    toggleBtn.textContent = "✔";
    toggleBtn.setAttribute("aria-label", "Mark complete");
    toggleBtn.addEventListener("click", () => toggleTask(id));

    const editBtn = document.createElement("button");
    editBtn.textContent = "✎";
    editBtn.classList.add("btn-edit");
    editBtn.setAttribute("aria-label", "Edit task");
    editBtn.addEventListener("click", () => openEditRow(id));

    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "✖";
    deleteBtn.setAttribute("aria-label", "Delete task");
    deleteBtn.addEventListener("click", () => {
        // Guard against accidental deletion — ask for confirmation first.
        const t = getTaskById(id);
        if (!t) return;
        if (confirm(`Delete "${t.text.substring(0, 60)}"?`)) {
            deleteTask(id);
        }
    });

    actions.appendChild(toggleBtn);
    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);
    return actions;
}

/**
 * Builds a complete <li> for one task.
 *
 * Uses `data-task-id` (not `data-index`) to stamp the stable task ID
 * on the element. openEditRow uses this attribute to locate the <li>
 * reliably regardless of filter or sort order.
 *
 * @param   {Task}    task
 * @param   {boolean} [isOverdue=false]
 * @returns {HTMLLIElement}
 */
function createTaskElement(task, isOverdue = false) {
    const li = document.createElement("li");
    li.classList.add(`task-priority-${task.priority}`);
    if (isOverdue) li.classList.add("task-overdue");
    li.dataset.taskId = task.id; // stable ID — survives any reordering

    li.appendChild(createTaskInfo(task, isOverdue));
    li.appendChild(createTaskActions(task.id));
    return li;
}

// ── Rendering — Inline Edit Row ───────────────────────────────────

/**
 * Replaces a task's <li> content with an inline edit row.
 *
 * Locates the <li> via `data-task-id` — works correctly regardless
 * of which panel the task appears in or whether a filter is active.
 *
 * @param {string} id — task.id
 */
function openEditRow(id) {
    const task = getTaskById(id);
    if (!task) return;

    renderStats();
    renderTaskList();
    renderOverdue();
    renderUpcoming();
    updateFilterButtons();
    if (typeof renderCalendar === "function") renderCalendar();
    if (typeof renderHeatmap  === "function") renderHeatmap(); // collapse any currently open edit row

    // Find the <li> by stable task ID, not DOM position
    const li = document.querySelector(`[data-task-id="${id}"]`);
    if (!li) return;

    li.classList.add("is-editing");
    li.innerHTML = "";
    li.appendChild(createEditRow(task));
    li.querySelector(".edit-input").focus();
}

/**
 * Builds the inline edit row: text input + priority select + date + Save/Cancel.
 *
 * commitEdit() is a closure over the form inputs and the task ID —
 * no parameters needed at call sites inside the row.
 *
 * @param   {Task} task
 * @returns {HTMLDivElement}
 */
function createEditRow(task) {
    const row = document.createElement("div");
    row.classList.add("edit-row");

    // Text input
    const input = document.createElement("input");
    input.type = "text";
    input.classList.add("edit-input");
    input.value = task.text;
    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter")  commitEdit();
        if (e.key === "Escape") renderTaskList(); // cancel: restore normal view
    });

    // Priority select
    const select = document.createElement("select");
    select.classList.add("edit-priority");
    PRIORITIES.forEach((p) => {
        const option = document.createElement("option");
        option.value = p;
        option.textContent = p.charAt(0).toUpperCase() + p.slice(1);
        if (p === task.priority) option.selected = true;
        select.appendChild(option);
    });

    // Date input
    const dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.classList.add("edit-date");
    dateInput.value = task.dueDate || "";

    // Save button
    const saveBtn = document.createElement("button");
    saveBtn.textContent = "Save";
    saveBtn.classList.add("btn-save");
    saveBtn.setAttribute("aria-label", "Save edit");
    saveBtn.addEventListener("click", commitEdit);

    // Cancel button
    const cancelBtn = document.createElement("button");
    cancelBtn.textContent = "✖";
    cancelBtn.classList.add("btn-cancel");
    cancelBtn.setAttribute("aria-label", "Cancel edit");
    cancelBtn.addEventListener("click", () => renderTaskList());

    /** Reads form inputs and dispatches to store.saveEdit(). */
    function commitEdit() {
        saveEdit(task.id, input.value, select.value, dateInput.value || null);
    }

    row.appendChild(input);
    row.appendChild(select);
    row.appendChild(dateInput);
    row.appendChild(saveBtn);
    row.appendChild(cancelBtn);
    return row;
}

// ── Rendering — Three Panels ──────────────────────────────────────

/**
 * Renders the main filtered task list.
 * Shows a contextual empty-state message when there are no results:
 *   - "no tasks at all" message when the store is empty
 *   - "no tasks in this filter" message when only the filter returns nothing
 * Applies the active sort key via sortTasks() before rendering.
 */
function renderTaskList() {
    const tasks = getTasks();
    taskList.innerHTML = "";
    const filtered = selectFilteredTasks(tasks, activeFilter, activeSortKey);

    if (filtered.length === 0) {
        const msg = document.createElement("li");
        msg.classList.add("empty-state");
        if (tasks.length === 0) {
            msg.textContent = "✨ No tasks yet — add one above!";
        } else {
            const label = activeFilter === "all" ? "tasks" : `${activeFilter} tasks`;
            msg.textContent = `No ${label} to show.`;
        }
        taskList.appendChild(msg);
        return;
    }

    filtered.forEach((task) => {
        taskList.appendChild(createTaskElement(task));
    });
}

/**
 * Renders the overdue panel. Hides the section entirely when empty.
 * getOverdueTasks() (utils.js) handles the date logic.
 */
function renderOverdue() {
    const tasks = getTasks();
    const panel      = document.getElementById("overduePanel");
    const overdueTasks = selectOverdueTasks(tasks);

    panel.hidden       = overdueTasks.length === 0;
    overdueList.innerHTML = "";
    overdueTasks.forEach((task) => {
        overdueList.appendChild(createTaskElement(task, true));
    });
}

/**
 * Renders the upcoming panel. Hides the section entirely when empty.
 * getUpcomingTasks() (utils.js) handles sorting and slicing.
 */
function renderUpcoming() {
    const tasks = getTasks();
    const panel          = document.getElementById("upcomingPanel");
    const upcomingTasks  = selectUpcomingTasks(tasks);

    panel.hidden         = upcomingTasks.length === 0;
    upcomingList.innerHTML = "";
    upcomingTasks.forEach((task) => {
        upcomingList.appendChild(createTaskElement(task));
    });
}

/**
 * Master render — always call this after any state change.
 * Keeps all panels in sync in one call.
 */
function renderAll() {
    renderStats();
    renderTaskList();
    renderOverdue();
    renderUpcoming();
    updateFilterButtons();
    if (typeof renderCalendar === "function") renderCalendar();
    if (typeof renderHeatmap  === "function") renderHeatmap();
}

// ── Stats Bar ──────────────────────────────────────────────────────

/**
 * Renders the KPI stats strip above the dashboard.
 * Computes all metrics from the single `tasks` array — no duplicated logic.
 */
function renderStats() {
    if (!statsBar) return;

    const tasks = getTasks();
    const { total, pending, completed, overdue, dueToday, streak } = selectStats(tasks);

    const kpis = [
        { label: "Total",     value: total,     icon: "📋" },
        { label: "Pending",   value: pending,   icon: "⏳" },
        { label: "Completed", value: completed, icon: "✅" },
        { label: "Overdue",   value: overdue,   icon: "⚠️",  urgent: overdue  > 0 },
        { label: "Due Today", value: dueToday,  icon: "📅",  urgent: dueToday > 0 },
        { label: "Streak",    value: `${streak}d`, icon: "🔥" },
    ];

    statsBar.innerHTML = kpis.map(({ label, value, icon, urgent }) =>
        `<div class="stat-card${urgent ? " stat-card--urgent" : ""}">
            <span class="stat-icon">${icon}</span>
            <span class="stat-value">${value}</span>
            <span class="stat-label">${label}</span>
        </div>`
    ).join("");
}

// ── Clear Completed ────────────────────────────────────────────────

/**
 * Removes all completed tasks after user confirmation.
 * Wired to #clearCompletedBtn.
 */
function clearCompleted() {
    const tasks = getTasks();
    const count = tasks.filter((t) => t.completed).length;
    if (count === 0) return;
    if (!confirm(`Remove all ${count} completed task${count > 1 ? "s" : ""}?`)) return;

    // Delete each completed task by ID (reuses the per-task deleteTask from store.js)
    tasks.filter((t) => t.completed)
         .map((t) => t.id)
         .forEach((id) => deleteTask(id));
    // No direct renderAll(); store will emit events which UI will handle.
}

// ── Add Task Handler ─────────────────────────────────────────────

/**
 * Reads the add-task form and dispatches to store.addTask().
 * Clears the form on success.
 */
function handleAddTask() {
    const text = taskInput.value.trim();
    if (!text) return;

    addTask(text, prioritySelect.value, dueDateInput.value || null);

    taskInput.value    = "";
    dueDateInput.value = "";
}

// ── Event Listeners ──────────────────────────────────────────────

addTaskBtn.addEventListener("click", handleAddTask);

taskInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleAddTask();
});

filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => setFilter(btn.dataset.filter));
});

if (sortSelect) {
    sortSelect.addEventListener("change", () => {
        activeSortKey = sortSelect.value;
        renderTaskList(); // only the task list needs to re-sort, not the full dashboard
        emit('sortChanged', activeSortKey);
    });
}

if (clearCompletedBtn) {
    clearCompletedBtn.addEventListener("click", clearCompleted);
}

// Subscribe to store events to keep UI in sync
subscribe((event) => {
    if (['taskAdded', 'taskUpdated', 'taskDeleted'].includes(event)) {
        renderAll();
    }
});

// ── Init ─────────────────────────────────────────────────────────
updateFilterButtons(); // mark "All" active + show counts before first render
renderAll();