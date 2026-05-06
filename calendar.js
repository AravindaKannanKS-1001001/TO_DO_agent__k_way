/**
 * calendar.js — Monthly calendar with priority-colored due dates.
 *
 * Isolation rules:
 *  - `calViewDate` is the ONLY variable that controls which month is shown.
 *    It is initialized once and mutated only by changeMonth(); renderCalendar()
 *    NEVER reinitializes it, so navigating months then adding/editing a task
 *    does NOT reset the view.
 *  - All event wiring uses addEventListener — no inline onclick strings.
 *
 * Depends on: utils.js (parseDateLocal, getToday), store.js (tasks)
 */

/** Tracks the currently displayed month. Mutated only by changeMonth(). */
let calViewDate = new Date();

const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
];

const DAY_ABBR = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/**
 * Renders the full calendar into #calendarContainer.
 * Safe to call repeatedly (on every renderAll) — never resets calViewDate.
 */
function renderCalendar() {
    const container = document.getElementById("calendarContainer");
    if (!container) return;

    const year  = calViewDate.getFullYear();
    const month = calViewDate.getMonth();

    // ── Build: header (nav + title) ──────────────────────────────────
    const header = document.createElement("div");
    header.classList.add("cal-header");

    const prevBtn = document.createElement("button");
    prevBtn.classList.add("cal-nav-btn");
    prevBtn.textContent = "←";
    prevBtn.setAttribute("aria-label", "Previous month");
    prevBtn.addEventListener("click", () => changeMonth(-1));

    const title = document.createElement("strong");
    title.textContent = `${MONTH_NAMES[month]} ${year}`;

    const nextBtn = document.createElement("button");
    nextBtn.classList.add("cal-nav-btn");
    nextBtn.textContent = "→";
    nextBtn.setAttribute("aria-label", "Next month");
    nextBtn.addEventListener("click", () => changeMonth(1));

    header.appendChild(prevBtn);
    header.appendChild(title);
    header.appendChild(nextBtn);

    // ── Build: day-of-week labels ─────────────────────────────────────
    const grid = document.createElement("div");
    grid.classList.add("calendar-grid");

    DAY_ABBR.forEach((abbr) => {
        const lbl = document.createElement("div");
        lbl.classList.add("cal-day-header");
        lbl.textContent = abbr;
        grid.appendChild(lbl);
    });

    // ── Compute: task priority per day ───────────────────────────────
    const tasks = getTasks();
    const tasksByDate = selectTasksByDate(tasks, year, month);

    // ── Build: empty leading cells ────────────────────────────────────
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    for (let i = 0; i < firstDayOfWeek; i++) {
        const empty = document.createElement("div");
        empty.classList.add("cal-cell", "empty");
        grid.appendChild(empty);
    }

    // ── Build: day cells ─────────────────────────────────────────────
    const today       = getToday();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let day = 1; day <= daysInMonth; day++) {
        const cellDate = new Date(year, month, day);
        const cell     = document.createElement("div");
        cell.classList.add("cal-cell");

        if (cellDate.getTime() === today.getTime()) {
            cell.classList.add("is-today");
        }
        if (tasksByDate[day]) {
            cell.classList.add(`pri-${tasksByDate[day]}`);
            // Build a useful tooltip: list task names for this day
            const dayTasks = tasks.filter((t) => {
                if (!t.dueDate || t.completed) return false;
                const d = parseDateLocal(t.dueDate);
                return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day;
            });
            cell.title = dayTasks.map((t) => `• ${t.text}`).join("\n");
        }

        cell.textContent = day;
        grid.appendChild(cell);
    }

    // ── Mount ─────────────────────────────────────────────────────────
    container.innerHTML = "";   // clear only after building — avoids flicker
    container.appendChild(header);
    container.appendChild(grid);
}

/**
 * Advances or retreats the calendar by `delta` months, then re-renders.
 * This is the ONLY function that mutates calViewDate.
 *
 * @param {number} delta — positive = next month, negative = previous
 */
function changeMonth(delta) {
    calViewDate.setMonth(calViewDate.getMonth() + delta);
    renderCalendar();
}
