// What your app does: adding, saving, counting, warnings.
// Copilot writes the code here, one Must at a time.

const menuButtons = document.querySelectorAll(".menu-button");

menuButtons.forEach((button) => {
  const menuGroup = button.closest(".menu-group");
  const section = document.querySelector(`#${button.getAttribute("aria-controls")}`);

  button.addEventListener("click", () => {
    const isOpen = menuGroup.classList.toggle("is-open");

    button.setAttribute("aria-expanded", String(isOpen));
    section.hidden = !isOpen;
  });
});

const todoList = document.querySelector("#todo-list");
const addTodoButton = document.querySelector("#add-todo-button");
const removeTasksButton = document.querySelector("#remove-tasks-button");
const confirmRemoveButton = document.querySelector("#confirm-remove-button");
const todoSaveStatus = document.querySelector("#todo-save-status");
const todoStorageKey = "schedule-todo-items";

function loadTodoItems() {
  try {
    const savedItems = localStorage.getItem(todoStorageKey);

    if (savedItems === null) {
      return [
        { text: "", completed: false },
        { text: "", completed: false },
        { text: "", completed: false }
      ];
    }

    const items = JSON.parse(savedItems);

    if (!Array.isArray(items)) {
      throw new Error("Saved to-do list has an invalid format.");
    }

    const tasks = items.map((item) => {
      if (typeof item === "string") {
        return { text: item, completed: false };
      }

      if (
        item === null ||
        typeof item.text !== "string" ||
        typeof item.completed !== "boolean"
      ) {
        throw new Error("Saved to-do list has an invalid format.");
      }

      return item;
    });

    return tasks;
  } catch (error) {
    console.error("Could not load the saved to-do list.", error);
    todoSaveStatus.textContent = "Could not load your saved list. Starting with a blank list.";
    return [
      { text: "", completed: false },
      { text: "", completed: false },
      { text: "", completed: false }
    ];
  }
}

let todoItems = loadTodoItems();
let isSelectingTasks = false;
const selectedTodoIndexes = new Set();

function saveTodoItems() {
  try {
    localStorage.setItem(todoStorageKey, JSON.stringify(todoItems));
    todoSaveStatus.textContent = "";
  } catch (error) {
    console.error("Could not save the to-do list.", error);
    todoSaveStatus.textContent = "Could not save your list on this device.";
  }

  renderTaskSummary();
}

function renderTodoItems() {
  todoList.replaceChildren();

  todoItems.forEach((item, index) => {
    const listItem = document.createElement("li");
    const row = document.createElement("div");
    const selectCheckbox = document.createElement("input");
    const checkbox = document.createElement("input");
    const input = document.createElement("input");

    row.className = "todo-row";

    selectCheckbox.className = "todo-select-checkbox";
    selectCheckbox.type = "checkbox";
    selectCheckbox.checked = selectedTodoIndexes.has(index);
    selectCheckbox.hidden = !isSelectingTasks;
    selectCheckbox.setAttribute("aria-label", `Select task ${index + 1} for removal`);
    selectCheckbox.addEventListener("change", () => {
      if (selectCheckbox.checked) {
        selectedTodoIndexes.add(index);
      } else {
        selectedTodoIndexes.delete(index);
      }

      confirmRemoveButton.disabled = selectedTodoIndexes.size === 0;
    });

    checkbox.className = "todo-checkbox";
    checkbox.type = "checkbox";
    checkbox.checked = item.completed;
    checkbox.setAttribute("aria-label", `Mark task ${index + 1} complete`);
    checkbox.addEventListener("change", () => {
      todoItems[index].completed = checkbox.checked;
      saveTodoItems();
    });

    input.className = "todo-input";
    input.type = "text";
    input.maxLength = 200;
    input.value = item.text;
    input.setAttribute("aria-label", `Task ${index + 1}`);
    input.addEventListener("input", () => {
      todoItems[index].text = input.value;
      saveTodoItems();
    });

    row.append(selectCheckbox, input, checkbox);
    listItem.append(row);
    todoList.append(listItem);
  });
}

renderTodoItems();

removeTasksButton.addEventListener("click", () => {
  isSelectingTasks = !isSelectingTasks;
  selectedTodoIndexes.clear();
  removeTasksButton.textContent = isSelectingTasks ? "Cancel selection" : "Remove tasks";
  confirmRemoveButton.hidden = !isSelectingTasks;
  confirmRemoveButton.disabled = true;
  renderTodoItems();
});

confirmRemoveButton.addEventListener("click", () => {
  if (selectedTodoIndexes.size === 0) {
    return;
  }

  todoItems = todoItems.filter((_, index) => !selectedTodoIndexes.has(index));
  selectedTodoIndexes.clear();
  isSelectingTasks = false;
  removeTasksButton.textContent = "Remove tasks";
  confirmRemoveButton.hidden = true;
  renderTodoItems();
  saveTodoItems();
});

addTodoButton.addEventListener("click", () => {
  todoItems.push({ text: "", completed: false });
  renderTodoItems();
  saveTodoItems();
  todoList.lastElementChild.querySelector(".todo-input").focus();
});

const calendarLayout = document.querySelector("#calendar-layout");
const calendarMonthYear = document.querySelector("#calendar-month-year");
const calendarGrid = document.querySelector("#calendar-grid");
const calendarDayPanel = document.querySelector("#calendar-day-panel");
const calendarSelectedDate = document.querySelector("#calendar-selected-date");
const calendarTaskForm = document.querySelector("#calendar-task-form");
const calendarTaskTime = document.querySelector("#calendar-task-time");
const calendarTaskInput = document.querySelector("#calendar-task-input");
const calendarTaskList = document.querySelector("#calendar-task-list");
const calendarSaveStatus = document.querySelector("#calendar-save-status");
const calendarStorageKey = "schedule-calendar-items";
let calendarViewDate = new Date();
let selectedCalendarDate = null;

function loadCalendarEntries() {
  try {
    const savedEntries = localStorage.getItem(calendarStorageKey);

    if (savedEntries === null) {
      return {};
    }

    const entries = JSON.parse(savedEntries);

    if (entries === null || Array.isArray(entries) || typeof entries !== "object") {
      throw new Error("Saved calendar has an invalid format.");
    }

    Object.values(entries).forEach((tasks) => {
      if (
        !Array.isArray(tasks) ||
        !tasks.every((task) =>
          task &&
          typeof task.time === "string" &&
          typeof task.text === "string"
        )
      ) {
        throw new Error("Saved calendar tasks have an invalid format.");
      }
    });

    return entries;
  } catch (error) {
    console.error("Could not load the saved calendar.", error);
    calendarSaveStatus.textContent = "Could not load saved calendar tasks.";
    return {};
  }
}

let calendarEntries = loadCalendarEntries();

function saveCalendarEntries() {
  try {
    localStorage.setItem(calendarStorageKey, JSON.stringify(calendarEntries));
    calendarSaveStatus.textContent = "";
  } catch (error) {
    console.error("Could not save the calendar.", error);
    calendarSaveStatus.textContent = "Could not save calendar tasks on this device.";
  }

  renderTaskSummary();
}

function getCalendarDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function renderCalendar() {
  const year = calendarViewDate.getFullYear();
  const month = calendarViewDate.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  calendarMonthYear.textContent = calendarViewDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric"
  });
  calendarGrid.replaceChildren();

  for (let cell = 0; cell < cellCount; cell += 1) {
    const day = cell - firstWeekday + 1;

    if (day < 1 || day > daysInMonth) {
      const emptyCell = document.createElement("span");
      emptyCell.className = "calendar-empty-day";
      calendarGrid.append(emptyCell);
      continue;
    }

    const date = new Date(year, month, day);
    const dateKey = getCalendarDateKey(date);
    const dayButton = document.createElement("button");

    dayButton.type = "button";
    dayButton.className = "calendar-day";
    dayButton.textContent = String(day);
    dayButton.setAttribute("aria-label", date.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    }));

    if (selectedCalendarDate === dateKey) {
      dayButton.classList.add("is-selected");
      dayButton.setAttribute("aria-pressed", "true");
    } else {
      dayButton.setAttribute("aria-pressed", "false");
    }

    dayButton.addEventListener("click", () => {
      selectedCalendarDate = dateKey;
      calendarDayPanel.hidden = false;
      calendarLayout.classList.add("has-selected-day");
      renderCalendar();
      renderCalendarTasks();
    });

    calendarGrid.append(dayButton);
  }
}

const reminderClock = document.querySelector("#reminder-clock");
      const reminderTimeInput = document.querySelector("#reminder-time");
      const reminderToggle = document.querySelector("#reminder-toggle");
      const reminderStatus = document.querySelector("#reminder-status");
      const reminderPopup = document.querySelector("#reminder-popup");
      const reminderDismiss = document.querySelector("#reminder-dismiss");
      const reminderStorageKey = "schedule-reminder-settings";
      const emptyReminderSettings = { time: "", enabled: false, scheduledAt: null };

      function loadReminderSettings() {
        try {
          const savedSettings = localStorage.getItem(reminderStorageKey);

          if (savedSettings === null) {
            return { ...emptyReminderSettings };
          }

          const settings = JSON.parse(savedSettings);

          if (settings === null || typeof settings !== "object") {
            throw new Error("Saved reminder settings have an invalid format.");
          }

          const hasValidTime =
            typeof settings.time === "string" &&
            (settings.time === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(settings.time));
          const hasValidSchedule =
            settings.scheduledAt === null ||
            (typeof settings.scheduledAt === "string" &&
              Number.isFinite(new Date(settings.scheduledAt).getTime()));

          if (
            typeof settings.enabled !== "boolean" ||
            !hasValidTime ||
            !hasValidSchedule
          ) {
            throw new Error("Saved reminder settings have an invalid format.");
          }

          return {
            time: settings.time,
            enabled: settings.enabled,
            scheduledAt: settings.scheduledAt
          };
        } catch (error) {
          console.error("Could not load the saved reminder settings.", error);
          reminderStatus.textContent = "Could not load the saved reminder settings.";
          return { ...emptyReminderSettings };
        }
      }

      let reminderSettings = loadReminderSettings();

      function saveReminderSettings() {
        try {
          localStorage.setItem(reminderStorageKey, JSON.stringify(reminderSettings));
          return true;
        } catch (error) {
          console.error("Could not save the reminder settings.", error);
          reminderStatus.textContent = "Could not save reminder settings on this device.";
          return false;
        }
      }

      function updateReminderClock() {
        reminderClock.textContent = new Date().toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        });
      }

      function getNextReminderDate(time) {
        const [hours, minutes] = time.split(":").map(Number);
        const reminderDate = new Date();
        reminderDate.setHours(hours, minutes, 0, 0);

        if (reminderDate.getTime() <= Date.now()) {
          reminderDate.setDate(reminderDate.getDate() + 1);
        }

        return reminderDate;
      }

      function updateReminderButton() {
        reminderToggle.textContent = reminderSettings.enabled
          ? "Disable reminder"
          : "Enable reminder";
      }

      function disableReminder(statusMessage) {
        reminderSettings.enabled = false;
        reminderSettings.scheduledAt = null;
        updateReminderButton();
        reminderStatus.textContent = statusMessage;
        saveReminderSettings();
      }

      function checkReminderTime() {
        if (!reminderSettings.enabled || reminderSettings.scheduledAt === null) {
          return;
        }

        if (Date.now() < new Date(reminderSettings.scheduledAt).getTime()) {
          return;
        }

        reminderPopup.hidden = false;
        reminderDismiss.focus();
        disableReminder("Your reminder popped up and was turned off.");
      }

      reminderTimeInput.value = reminderSettings.time;
      updateReminderButton();
      updateReminderClock();
      setInterval(updateReminderClock, 1000);
      setInterval(checkReminderTime, 1000);

      if (reminderSettings.enabled) {
        const scheduledTime = new Date(reminderSettings.scheduledAt).getTime();

        if (scheduledTime <= Date.now()) {
          disableReminder("The reminder time passed while the app was closed. Enable it again to set a new time.");
        }
      }

      reminderDismiss.addEventListener("click", () => {
        reminderPopup.hidden = true;
        document.querySelector("#reminders-button").focus();
      });

      reminderTimeInput.addEventListener("change", () => {
        reminderSettings.time = reminderTimeInput.value;

        if (reminderSettings.enabled) {
          if (reminderSettings.time === "") {
            disableReminder("Choose a time before enabling the reminder.");
            return;
          }

          reminderSettings.scheduledAt = getNextReminderDate(reminderSettings.time).toISOString();
          reminderStatus.textContent = "Reminder time updated.";
        }

        saveReminderSettings();
      });

      reminderToggle.addEventListener("click", () => {
        if (reminderSettings.enabled) {
          disableReminder("Reminder disabled.");
          return;
        }

        if (reminderTimeInput.value === "") {
          reminderStatus.textContent = "Choose a reminder time first.";
          reminderTimeInput.focus();
          return;
        }

        reminderSettings.time = reminderTimeInput.value;
        reminderSettings.scheduledAt = getNextReminderDate(reminderSettings.time).toISOString();
        reminderSettings.enabled = true;
        updateReminderButton();
        if (saveReminderSettings()) {
          reminderStatus.textContent = "Reminder enabled. It will turn off after it pops up.";
        } else {
          reminderSettings.enabled = false;
          reminderSettings.scheduledAt = null;
          updateReminderButton();
        }
      });

function renderCalendarTasks() {
  if (selectedCalendarDate === null) {
    return;
  }

  const selectedDate = new Date(`${selectedCalendarDate}T00:00:00`);
  calendarSelectedDate.textContent = selectedDate.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });
  calendarTaskList.replaceChildren();

  (calendarEntries[selectedCalendarDate] || []).forEach((task, index) => {
    const listItem = document.createElement("li");
    const row = document.createElement("div");
    const timeInput = document.createElement("input");
    const taskText = document.createElement("span");
    const removeButton = document.createElement("button");
    const taskDate = selectedCalendarDate;

    row.className = "calendar-task-row";
    timeInput.className = "calendar-task-time";
    timeInput.type = "time";
    timeInput.value = task.time;
    timeInput.setAttribute("aria-label", `Time for ${task.text}`);
    timeInput.addEventListener("change", () => {
      calendarEntries[taskDate][index].time = timeInput.value;
      saveCalendarEntries();
    });

    taskText.className = "calendar-task-text";
    taskText.textContent = task.text;

    removeButton.className = "calendar-task-remove";
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove task: ${task.text}`);
    removeButton.addEventListener("click", () => {
      if (!window.confirm("Remove this task from the calendar?")) {
        return;
      }

      calendarEntries[taskDate].splice(index, 1);

      if (calendarEntries[taskDate].length === 0) {
        delete calendarEntries[taskDate];
      }

      saveCalendarEntries();
      renderCalendarTasks();
    });

    row.append(timeInput, taskText, removeButton);
    listItem.append(row);
    calendarTaskList.append(listItem);
  });
}

document.querySelector("#calendar-previous").addEventListener("click", () => {
  calendarViewDate = new Date(
    calendarViewDate.getFullYear(),
    calendarViewDate.getMonth() - 1,
    1
  );
  selectedCalendarDate = null;
  calendarDayPanel.hidden = true;
  calendarLayout.classList.remove("has-selected-day");
  renderCalendar();
});

document.querySelector("#calendar-next").addEventListener("click", () => {
  calendarViewDate = new Date(
    calendarViewDate.getFullYear(),
    calendarViewDate.getMonth() + 1,
    1
  );
  selectedCalendarDate = null;
  calendarDayPanel.hidden = true;
  calendarLayout.classList.remove("has-selected-day");
  renderCalendar();
});

calendarTaskForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (selectedCalendarDate === null) {
    return;
  }

  const text = calendarTaskInput.value.trim();

  if (text === "") {
    calendarTaskInput.focus();
    return;
  }

  calendarEntries[selectedCalendarDate] ??= [];
  calendarEntries[selectedCalendarDate].push({
    time: calendarTaskTime.value,
    text
  });
  saveCalendarEntries();
  renderCalendarTasks();
  calendarTaskInput.value = "";
  calendarTaskInput.focus();
});

renderCalendar();

const timetableBody = document.querySelector("#timetable-body");
const timetableAddRowButton = document.querySelector("#timetable-add-row");
const timetableStatus = document.querySelector("#timetable-status");
const timetableRemoveRowsButton = document.querySelector("#timetable-remove-rows");
const timetableConfirmRemoveButton = document.querySelector("#timetable-confirm-remove");
const timetableStorageKey = "schedule-weekly-timetable";
const timetableDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
let isSelectingTimetableRows = false;
const selectedTimetableRows = new Set();

function createEmptyTimetableRow() {
  return {
    time: "",
    cells: timetableDays.map(() => ({ text: "", color: "#ffffff" }))
  };
}

function loadTimetableRows() {
  try {
    const savedRows = localStorage.getItem(timetableStorageKey);

    if (savedRows === null) {
      return Array.from({ length: 7 }, createEmptyTimetableRow);
    }

    const rows = JSON.parse(savedRows);

    if (
      !Array.isArray(rows) ||
      !rows.every((row) =>
        row &&
        typeof row.time === "string" &&
        Array.isArray(row.cells) &&
        row.cells.length === timetableDays.length &&
        row.cells.every((cell) =>
          cell &&
          typeof cell.text === "string" &&
          typeof cell.color === "string" &&
          /^#[0-9a-f]{6}$/i.test(cell.color)
        )
      )
    ) {
      throw new Error("Saved timetable has an invalid format.");
    }

    return rows;
  } catch (error) {
    console.error("Could not load the saved timetable.", error);
    timetableStatus.textContent = "Could not load the saved timetable.";
    return Array.from({ length: 7 }, createEmptyTimetableRow);
  }
}

let timetableRows = loadTimetableRows();

function renderTaskSummary() {
  const summaryTasks = [];

  todoItems.forEach((item) => {
    const text = item.text.trim();
    if (text && !item.completed) {
      summaryTasks.push(`To-do: ${text}`);
    }
  });

  Object.entries(calendarEntries)
    .sort(([firstDate], [secondDate]) => firstDate.localeCompare(secondDate))
    .forEach(([date, tasks]) => {
      const parsedDate = new Date(`${date}T00:00:00`);
      const dateLabel = Number.isNaN(parsedDate.getTime())
        ? date
        : parsedDate.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric"
          });

      tasks.forEach((task) => {
        const time = task.time ? ` at ${task.time}` : "";
        summaryTasks.push(`Calendar: ${dateLabel}${time} - ${task.text}`);
      });
    });

  timetableRows.forEach((row) => {
    row.cells.forEach((cell, dayIndex) => {
      const text = cell.text.trim();
      if (text) {
        const time = row.time ? ` at ${row.time}` : "";
        summaryTasks.push(`Timetable: ${timetableDays[dayIndex]}${time} - ${text}`);
      }
    });
  });

  const taskSummaryList = document.querySelector("#task-summary-list");
  const taskSummaryEmpty = document.querySelector("#task-summary-empty");
  taskSummaryList.replaceChildren();

  summaryTasks.forEach((task) => {
    const listItem = document.createElement("li");
    listItem.textContent = task;
    taskSummaryList.append(listItem);
  });

  taskSummaryEmpty.hidden = summaryTasks.length > 0;
}

function saveTimetableRows() {
  try {
    localStorage.setItem(timetableStorageKey, JSON.stringify(timetableRows));
    timetableStatus.textContent = "";
  } catch (error) {
    console.error("Could not save the timetable.", error);
    timetableStatus.textContent = "Could not save the timetable on this device.";
  }

  renderTaskSummary();
}

function renderTimetable() {
  timetableBody.replaceChildren();

  timetableRows.forEach((row, rowIndex) => {
    const tableRow = document.createElement("tr");
    const timeCell = document.createElement("td");
    const timeControls = document.createElement("div");
    const selectCheckbox = document.createElement("input");
    const timeInput = document.createElement("input");

    timeControls.className = "timetable-time-cell";

    selectCheckbox.className = "timetable-row-select";
    selectCheckbox.type = "checkbox";
    selectCheckbox.checked = selectedTimetableRows.has(rowIndex);
    selectCheckbox.hidden = !isSelectingTimetableRows;
    selectCheckbox.setAttribute("aria-label", `Select time row ${rowIndex + 1} for removal`);
    selectCheckbox.addEventListener("change", () => {
      if (selectCheckbox.checked) {
        selectedTimetableRows.add(rowIndex);
      } else {
        selectedTimetableRows.delete(rowIndex);
      }

      timetableConfirmRemoveButton.disabled = selectedTimetableRows.size === 0;
    });

    timeInput.className = "timetable-time";
    timeInput.type = "time";
    timeInput.value = row.time;
    timeInput.setAttribute("aria-label", `Time for row ${rowIndex + 1}`);
    timeInput.addEventListener("input", () => {
      timetableRows[rowIndex].time = timeInput.value;
      saveTimetableRows();
    });

    timeControls.append(selectCheckbox, timeInput);
    timeCell.append(timeControls);
    tableRow.append(timeCell);

    row.cells.forEach((cell, dayIndex) => {
      const tableCell = document.createElement("td");
      const cellContent = document.createElement("div");
      const textInput = document.createElement("textarea");
      const colorLabel = document.createElement("label");
      const colorInput = document.createElement("input");

      tableCell.style.backgroundColor = cell.color;
      cellContent.className = "timetable-cell";

      textInput.rows = 1;
      textInput.value = cell.text;
      textInput.maxLength = 200;
      textInput.setAttribute(
        "aria-label",
        `${timetableDays[dayIndex]} task for time row ${rowIndex + 1}`
      );
      textInput.addEventListener("input", () => {
        timetableRows[rowIndex].cells[dayIndex].text = textInput.value;
        saveTimetableRows();
      });

      colorLabel.className = "timetable-color-control";
      colorLabel.append("Color ");
      colorInput.type = "color";
      colorInput.value = cell.color;
      colorInput.setAttribute(
        "aria-label",
        `Choose color for ${timetableDays[dayIndex]} time row ${rowIndex + 1}`
      );
      colorInput.addEventListener("input", () => {
        timetableRows[rowIndex].cells[dayIndex].color = colorInput.value;
        tableCell.style.backgroundColor = colorInput.value;
        saveTimetableRows();
      });
      colorLabel.append(colorInput);

      cellContent.append(textInput, colorLabel);
      tableCell.append(cellContent);
      tableRow.append(tableCell);
    });

    timetableBody.append(tableRow);
  });
}

renderTimetable();
renderTaskSummary();
window.addEventListener("pagehide", saveTimetableRows);

timetableAddRowButton.addEventListener("click", () => {
  timetableRows.push(createEmptyTimetableRow());
  renderTimetable();
  saveTimetableRows();
});

timetableRemoveRowsButton.addEventListener("click", () => {
  isSelectingTimetableRows = !isSelectingTimetableRows;
  selectedTimetableRows.clear();
  timetableRemoveRowsButton.textContent = isSelectingTimetableRows
    ? "Cancel selection"
    : "Remove time rows";
  timetableConfirmRemoveButton.hidden = !isSelectingTimetableRows;
  timetableConfirmRemoveButton.disabled = true;
  renderTimetable();
});

timetableConfirmRemoveButton.addEventListener("click", () => {
  if (selectedTimetableRows.size === 0) {
    return;
  }

  timetableRows = timetableRows.filter((_, index) => !selectedTimetableRows.has(index));
  selectedTimetableRows.clear();
  isSelectingTimetableRows = false;
  timetableRemoveRowsButton.textContent = "Remove time rows";
  timetableConfirmRemoveButton.hidden = true;
  renderTimetable();
  saveTimetableRows();
});
