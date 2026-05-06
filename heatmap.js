/**
 * heatmap.js — GitHub-style productivity heatmap with month labels.
 *
 * Renders the past ~52 weeks (364 days) as a 7-row grid of colored squares.
 * Color intensity = number of tasks completed on that day (from `completedAt`).
 * Month abbreviations are overlaid above the correct week columns.
 *
 * Depends on: utils.js (getToday), store.js (tasks)
 */

const HEATMAP_MONTH_ABBR = [
    "Jan","Feb","Mar","Apr","May","Jun",
    "Jul","Aug","Sep","Oct","Nov","Dec"
];

function renderHeatmap() {
    const container = document.getElementById("heatmapContainer");
    if (!container) return;

    // ── Frequency map: dateStr → count ───────────────────────────────
    const tasks = getTasks();
    const completionCounts = selectHeatmapData(tasks);

    // ── Date range: start on the Sunday ≥ 364 days ago ───────────────
    const today     = getToday();
    const startDate = new Date(today.getTime());
    startDate.setDate(today.getDate() - 364);
    while (startDate.getDay() !== 0) {
        startDate.setDate(startDate.getDate() - 1);
    }

    const totalDays = Math.round((today - startDate) / 864e5) + 1;
    const totalCols = Math.ceil(totalDays / 7);

    // ── Collect month-label positions (column index → month abbr) ────
    // A label appears at the first column that belongs to a new month.
    const monthLabels = {}; // colIndex → "Jan" etc.
    let lastMonth = -1;
    for (let col = 0; col < totalCols; col++) {
        const colDate = new Date(startDate.getTime());
        colDate.setDate(startDate.getDate() + col * 7);
        const m = colDate.getMonth();
        if (m !== lastMonth) {
            monthLabels[col] = HEATMAP_MONTH_ABBR[m];
            lastMonth = m;
        }
    }

    // ── Build month-label row ─────────────────────────────────────────
    // Each cell = 9px wide + 2px gap = 11px per column.
    const CELL = 11; // px per column
    const monthRow = document.createElement("div");
    monthRow.classList.add("heatmap-months");
    monthRow.style.position = "relative";
    monthRow.style.height   = "14px";

    Object.entries(monthLabels).forEach(([colStr, abbr]) => {
        const col   = Number(colStr);
        const label = document.createElement("span");
        label.classList.add("heatmap-month-label");
        label.textContent   = abbr;
        label.style.left    = `${col * CELL}px`;
        label.style.position = "absolute";
        monthRow.appendChild(label);
    });

    // ── Build cell grid ───────────────────────────────────────────────
    const grid = document.createElement("div");
    grid.classList.add("heatmap-grid");

    const cursor = new Date(startDate.getTime());
    for (let i = 0; i < totalDays; i++) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, "0");
        const d = String(cursor.getDate()).padStart(2, "0");
        const dateStr = `${y}-${m}-${d}`;

        const cell = document.createElement("div");
        cell.classList.add("heatmap-cell");

        if (cursor.getTime() > today.getTime()) {
            // Future padding cell — invisible spacer
            cell.classList.add("empty");
        } else {
            const count = completionCounts[dateStr] || 0;
            let level = 0;
            if      (count >= 5) level = 5;
            else if (count >= 3) level = 4;
            else if (count === 2) level = 3;
            else if (count === 1) level = 1;

            if (level > 0) cell.classList.add(`hm-level-${level}`);
            cell.title = `${dateStr}: ${count} task${count !== 1 ? "s" : ""} completed`;
        }

        grid.appendChild(cell);
        cursor.setDate(cursor.getDate() + 1);
    }

    // ── Build legend ──────────────────────────────────────────────────
    const legend = document.createElement("div");
    legend.classList.add("heatmap-legend");
    legend.innerHTML = `
        <span>Less</span>
        <div class="heatmap-cell"></div>
        <div class="heatmap-cell hm-level-1"></div>
        <div class="heatmap-cell hm-level-3"></div>
        <div class="heatmap-cell hm-level-4"></div>
        <div class="heatmap-cell hm-level-5"></div>
        <span>More</span>
    `;

    // ── Mount wrapper ─────────────────────────────────────────────────
    const wrapper = document.createElement("div");
    wrapper.classList.add("heatmap-wrapper");
    wrapper.appendChild(monthRow);
    wrapper.appendChild(grid);
    wrapper.appendChild(legend);

    container.innerHTML = "";
    container.appendChild(wrapper);
}
