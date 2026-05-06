/**
 * store.js — Protected state management.
 *
 * Internal mutable `tasks` array is hidden. Exposes read‑only access via `getTasks()`.
 * Consumers subscribe to state change events (`taskAdded`, `taskUpdated`, `taskDeleted`).
 * Action functions mutate state, persist, emit events, and do **not** touch the UI directly.
 */

// ---------------------------------------------------------------------------
// Pub/Sub infrastructure
// ---------------------------------------------------------------------------
const listeners = new Set();
function subscribe(fn) { listeners.add(fn); }
function unsubscribe(fn) { listeners.delete(fn); }
function emit(event, payload) {
    listeners.forEach((fn) => fn(event, payload));
}

/** Returns a shallow copy of the current tasks array – callers cannot mutate the store directly. */
function getTasks() { return tasks.slice(); }

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------
function loadTasks() {
    const stored = localStorage.getItem("tasks");
    if (!stored) return [];
    return JSON.parse(stored).map(({ id, text, priority, completed, dueDate, completedAt }) =>
        createTask(text, priority, completed, dueDate, id ?? null, completedAt ?? null)
    );
}
function saveTasks() { localStorage.setItem("tasks", JSON.stringify(tasks)); }

// ---------------------------------------------------------------------------
// Task factory (single source)
// ---------------------------------------------------------------------------
function createTask(text, priority = "medium", completed = false, dueDate = null, id = null, completedAt = null) {
    let finalCompletedAt = completedAt;
    if (completed && !finalCompletedAt) {
        const d = new Date();
        finalCompletedAt = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return {
        id: id || crypto.randomUUID(),
        text,
        priority: PRIORITIES.includes(priority) ? priority : "medium",
        completed,
        dueDate: dueDate || null,
        completedAt: finalCompletedAt,
    };
}

// ---------------------------------------------------------------------------
// Private mutable state
// ---------------------------------------------------------------------------
let tasks = loadTasks();

// ---------------------------------------------------------------------------
// Helper to lookup a task by stable ID (used by UI actions)
// ---------------------------------------------------------------------------
function getTaskById(id) { return tasks.find((t) => t.id === id); }

// ---------------------------------------------------------------------------
// Action methods – mutate state, persist, emit events
// ---------------------------------------------------------------------------
function addTask(text, priority, dueDate) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const task = createTask(trimmed, priority, false, dueDate);
    tasks.push(task);
    saveTasks();
    emit('taskAdded', task);
}

function toggleTask(id) {
    const task = getTaskById(id);
    if (!task) return;
    task.completed = !task.completed;
    if (task.completed) {
        const d = new Date();
        task.completedAt = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    } else {
        task.completedAt = null;
    }
    saveTasks();
    emit('taskUpdated', task);
}

function deleteTask(id) {
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) return;
    const [removed] = tasks.splice(index, 1);
    saveTasks();
    emit('taskDeleted', removed);
}

function saveEdit(id, newText, newPriority, newDueDate) {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const old = tasks[idx];
    const updated = createTask(trimmed, newPriority, old.completed, newDueDate || null, id, old.completedAt);
    tasks[idx] = updated;
    saveTasks();
    emit('taskUpdated', updated);
}

// ---------------------------------------------------------------------------
// Exported API (globals for script inclusion)
// ---------------------------------------------------------------------------
window.getTasks = getTasks;
window.subscribe = subscribe;
window.unsubscribe = unsubscribe;
window.emit = emit;
window.getTaskById = getTaskById;
window.addTask = addTask;
window.toggleTask = toggleTask;
window.deleteTask = deleteTask;
window.saveEdit = saveEdit;
