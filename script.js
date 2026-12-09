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

const notesButton = document.querySelector("#notes-button");
const notesDrawingMode = document.querySelector("#notes-drawing-mode");
const notesAlignedMode = document.querySelector("#notes-aligned-mode");
const notesDrawModeButton = document.querySelector("#notes-draw-mode-button");
const notesAlignedModeButton = document.querySelector("#notes-aligned-mode-button");
const notesUndoButton = document.querySelector("#notes-undo-button");
const notesRedoButton = document.querySelector("#notes-redo-button");
const notesBoard = document.querySelector("#notes-drawing-board");
const notesCanvas = document.querySelector("#notes-canvas");
const notesContext = notesCanvas.getContext("2d");
const notesTextLayer = document.querySelector("#notes-text-layer");
const notesBrush = document.querySelector("#notes-brush");
const notesColour = document.querySelector("#notes-colour");
const notesBrushSize = document.querySelector("#notes-brush-size");
const notesAddTextButton = document.querySelector("#notes-add-text-button");
const notesClearButton = document.querySelector("#notes-clear-button");
const notesConfirmClearButton = document.querySelector("#notes-confirm-clear-button");
const notesAlignedEditor = document.querySelector("#notes-aligned-editor");
const notesHighlightButton = document.querySelector("#notes-highlight-button");
const notesSaveStatus = document.querySelector("#notes-save-status");
const notesStorageKey = "schedule-notes";
const emptyNotes = {
  strokes: [],
  textBoxes: [],
  alignedText: "",
  alignedHighlights: [],
  boardHeight: 360
};

function loadNotes() {
  try {
    const savedNotes = localStorage.getItem(notesStorageKey);

    if (savedNotes === null) {
      return { ...emptyNotes };
    }

    const notes = JSON.parse(savedNotes);
    const alignedHighlights = notes?.alignedHighlights ?? [];
    if (
      notes === null ||
      typeof notes !== "object" ||
      !Array.isArray(notes.strokes) ||
      !Array.isArray(notes.textBoxes) ||
      typeof notes.alignedText !== "string" ||
      !Array.isArray(alignedHighlights) ||
      !alignedHighlights.every((highlight) =>
        highlight !== null &&
        Number.isInteger(highlight.start) &&
        Number.isInteger(highlight.end) &&
        highlight.start >= 0 &&
        highlight.end > highlight.start &&
        highlight.end <= notes.alignedText.length
      ) ||
      (notes.boardHeight !== undefined &&
        (!Number.isFinite(notes.boardHeight) || notes.boardHeight < 360))
    ) {
      throw new Error("Saved notes have an invalid format.");
    }

    const strokes = notes.strokes.map((stroke) => {
      if (
        stroke === null ||
        !["pen", "highlighter", "eraser"].includes(stroke.tool) ||
        typeof stroke.colour !== "string" ||
        !/^#[0-9a-f]{6}$/i.test(stroke.colour) ||
        !Number.isFinite(stroke.size) ||
        stroke.size < 2 ||
        stroke.size > 32 ||
        !Array.isArray(stroke.points) ||
        stroke.points.length === 0
      ) {
        throw new Error("Saved notes have an invalid drawing.");
      }

      const points = stroke.points.map((point) => {
        if (
          point === null ||
          !Number.isFinite(point.x) ||
          !Number.isFinite(point.y) ||
          point.x < 0 ||
          point.x > 1 ||
          point.y < 0 ||
          point.y > 1
        ) {
          throw new Error("Saved notes have an invalid drawing point.");
        }

        return { x: point.x, y: point.y };
      });

      return {
        tool: stroke.tool,
        colour: stroke.colour,
        size: stroke.size,
        points
      };
    });

    if (!notes.textBoxes.every((text) => typeof text === "string")) {
      throw new Error("Saved notes have an invalid text box.");
    }

    return {
      strokes,
      textBoxes: notes.textBoxes,
      alignedText: notes.alignedText,
      alignedHighlights: mergeAlignedHighlights(alignedHighlights),
      boardHeight: notes.boardHeight || 360
    };
  } catch (error) {
    console.error("Could not load saved notes.", error);
    notesSaveStatus.textContent = "Could not load saved notes. Starting with a blank note.";
    return { ...emptyNotes };
  }
}

let notesData = loadNotes();
let activeNotesStroke = null;
let activeNotesPointerId = null;
let isConfirmingNotesClear = false;
let isTextHighlightMode = false;
let activeNotesHighlightPointerId = null;
let activeNotesHighlightBaseline = null;
let activeNotesHighlightChanged = false;
let previousNotesHighlightOffset = null;
const notesUndoStack = [];
const notesRedoStack = [];
const notesHistoryLimit = 20;
let pendingNotesTextSnapshot = null;
let pendingNotesTextChanged = false;

function saveNotes() {
  try {
    localStorage.setItem(notesStorageKey, JSON.stringify(notesData));
    notesSaveStatus.textContent = "Notes saved on this device.";
    return true;
  } catch (error) {
    console.error("Could not save notes.", error);
    notesSaveStatus.textContent = "Could not save notes on this device.";
    return false;
  }
}

function mergeAlignedHighlights(highlights) {
  const sortedHighlights = highlights
    .filter((highlight) =>
      Number.isInteger(highlight.start) &&
      Number.isInteger(highlight.end) &&
      highlight.start >= 0 &&
      highlight.end > highlight.start
    )
    .sort((first, second) => first.start - second.start);
  const mergedHighlights = [];

  sortedHighlights.forEach((highlight) => {
    const previousHighlight = mergedHighlights[mergedHighlights.length - 1];
    if (previousHighlight && highlight.start <= previousHighlight.end) {
      previousHighlight.end = Math.max(previousHighlight.end, highlight.end);
    } else {
      mergedHighlights.push({ start: highlight.start, end: highlight.end });
    }
  });

  return mergedHighlights;
}

function readAlignedEditorContent() {
  let text = "";
  const highlights = [];

  function visitNode(node, isHighlighted) {
    if (node.nodeType === Node.TEXT_NODE) {
      const nodeText = node.nodeValue || "";
      const start = text.length;
      text += nodeText;
      if (isHighlighted && nodeText.length > 0) {
        highlights.push({ start, end: text.length });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }

    if (node.tagName === "BR") {
      return;
    }

    const childIsHighlighted = isHighlighted || node.tagName === "MARK";
    node.childNodes.forEach((child) => visitNode(child, childIsHighlighted));
  }

  notesAlignedEditor.childNodes.forEach((child) => visitNode(child, false));
  return { text, highlights: mergeAlignedHighlights(highlights) };
}

function renderAlignedEditor() {
  const fragment = document.createDocumentFragment();
  const highlights = mergeAlignedHighlights(notesData.alignedHighlights);
  let textPosition = 0;

  highlights.forEach((highlight) => {
    const start = Math.min(highlight.start, notesData.alignedText.length);
    const end = Math.min(highlight.end, notesData.alignedText.length);
    if (start >= end) {
      return;
    }
    if (start > textPosition) {
      fragment.append(document.createTextNode(notesData.alignedText.slice(textPosition, start)));
    }
    const mark = document.createElement("mark");
    mark.textContent = notesData.alignedText.slice(start, end);
    fragment.append(mark);
    textPosition = end;
  });

  if (textPosition < notesData.alignedText.length) {
    fragment.append(document.createTextNode(notesData.alignedText.slice(textPosition)));
  }

  notesAlignedEditor.replaceChildren(fragment);
}

function getAlignedTextOffset(container, node, offset) {
  const range = document.createRange();
  range.selectNodeContents(container);
  range.setEnd(node, offset);
  return range.toString().length;
}

function getAlignedTextOffsetAtPoint(clientX, clientY) {
  let node;
  let offset;

  if (typeof document.caretPositionFromPoint === "function") {
    const caret = document.caretPositionFromPoint(clientX, clientY);
    if (caret === null) {
      return null;
    }
    node = caret.offsetNode;
    offset = caret.offset;
  } else if (typeof document.caretRangeFromPoint === "function") {
    const caret = document.caretRangeFromPoint(clientX, clientY);
    if (caret === null) {
      return null;
    }
    node = caret.startContainer;
    offset = caret.startOffset;
  } else {
    return null;
  }

  if (!notesAlignedEditor.contains(node)) {
    return null;
  }

  return getAlignedTextOffset(notesAlignedEditor, node, offset);
}

function addAlignedHighlightBetweenOffsets(firstOffset, secondOffset) {
  const textLength = notesData.alignedText.length;
  if (textLength === 0) {
    return false;
  }

  const start = Math.max(0, Math.min(firstOffset, secondOffset, textLength - 1));
  const end = Math.min(textLength, Math.max(firstOffset, secondOffset) + 1);
  const updatedHighlights = mergeAlignedHighlights([
    ...notesData.alignedHighlights,
    { start, end }
  ]);
  const isChanged =
    updatedHighlights.length !== notesData.alignedHighlights.length ||
    updatedHighlights.some((highlight, index) =>
      highlight.start !== notesData.alignedHighlights[index]?.start ||
      highlight.end !== notesData.alignedHighlights[index]?.end
    );

  if (!isChanged) {
    return false;
  }

  if (!activeNotesHighlightChanged && activeNotesHighlightBaseline !== null) {
    addNotesUndoSnapshot(activeNotesHighlightBaseline);
    activeNotesHighlightBaseline = null;
    activeNotesHighlightChanged = true;
  }

  notesData.alignedHighlights = updatedHighlights;
  renderAlignedEditor();
  return true;
}

function setTextHighlightMode(isEnabled) {
  isTextHighlightMode = isEnabled;
  notesHighlightButton.textContent = isEnabled ? "Stop highlighting" : "Start highlighting";
  notesHighlightButton.setAttribute("aria-pressed", String(isEnabled));
  notesHighlightButton.classList.toggle("is-active", isEnabled);
  notesAlignedEditor.classList.toggle("is-highlighting", isEnabled);
  notesSaveStatus.textContent = isEnabled
    ? "Drag over the text to highlight it."
    : "Highlighting turned off.";
}

function cloneNotesData() {
  return JSON.parse(JSON.stringify(notesData));
}

function updateNotesHistoryButtons() {
  notesUndoButton.disabled = notesUndoStack.length === 0 && !pendingNotesTextChanged;
  notesRedoButton.disabled = notesRedoStack.length === 0;
}

function addNotesUndoSnapshot(snapshot) {
  notesUndoStack.push(snapshot);
  if (notesUndoStack.length > notesHistoryLimit) {
    notesUndoStack.shift();
  }
  notesRedoStack.length = 0;
  updateNotesHistoryButtons();
}

function beginNotesTextEdit() {
  if (pendingNotesTextSnapshot === null) {
    pendingNotesTextSnapshot = cloneNotesData();
  }
}

function markNotesTextChanged() {
  beginNotesTextEdit();
  pendingNotesTextChanged = true;
  notesRedoStack.length = 0;
  updateNotesHistoryButtons();
}

function finishNotesTextEdit() {
  if (pendingNotesTextSnapshot !== null && pendingNotesTextChanged) {
    addNotesUndoSnapshot(pendingNotesTextSnapshot);
  }
  pendingNotesTextSnapshot = null;
  pendingNotesTextChanged = false;
  updateNotesHistoryButtons();
}

function recordNotesUndoStep() {
  finishNotesTextEdit();
  addNotesUndoSnapshot(cloneNotesData());
}

function restoreNotesHistory(sourceStack, destinationStack, statusMessage) {
  finishNotesTextEdit();
  if (sourceStack.length === 0) {
    return;
  }

  destinationStack.push(cloneNotesData());
  notesData = sourceStack.pop();
  renderAlignedEditor();
  notesBoard.style.height = `${notesData.boardHeight}px`;
  renderNotesTextBoxes();
  updateNotesHistoryButtons();

  if (saveNotes()) {
    notesSaveStatus.textContent = statusMessage;
  }
}

function updateNotesBoardLayout() {
  const boardWidth = notesBoard.clientWidth;
  if (boardWidth === 0) {
    return;
  }

  const boxWidth = 220;
  const gap = 12;
  const padding = 12;
  const columns = Math.max(1, Math.floor((boardWidth - padding * 2 + gap) / (boxWidth + gap)));
  const rows = Math.ceil(notesData.textBoxes.length / columns);
  const boxHeight = 120;
  const rowHeight = 132;
  const desiredBoardHeight = Math.max(
    360,
    padding * 2 + boxHeight + Math.max(0, rows - 1) * rowHeight
  );
  const boardHeight = Math.max(notesData.boardHeight, desiredBoardHeight);

  if (boardHeight > notesData.boardHeight) {
    const heightScale = notesData.boardHeight / boardHeight;
    notesData.strokes.forEach((stroke) => {
      stroke.points.forEach((point) => {
        point.y *= heightScale;
      });
    });
    notesData.boardHeight = boardHeight;
    saveNotes();
  }

  notesBoard.style.height = `${boardHeight}px`;

  [...notesTextLayer.children].forEach((textBox, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    textBox.style.left = `${padding + column * (boxWidth + gap)}px`;
    textBox.style.top = `${padding + row * rowHeight}px`;
  });
}

function drawSavedNotesStroke(stroke, boardWidth, boardHeight) {
  const firstPoint = stroke.points[0];
  notesContext.save();
  notesContext.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
  notesContext.globalAlpha = stroke.tool === "highlighter" ? 0.3 : 1;
  notesContext.strokeStyle = stroke.colour;
  notesContext.fillStyle = stroke.colour;
  notesContext.lineWidth = stroke.size;
  notesContext.lineCap = "round";
  notesContext.lineJoin = "round";
  notesContext.beginPath();

  if (stroke.points.length === 1) {
    notesContext.arc(
      firstPoint.x * boardWidth,
      firstPoint.y * boardHeight,
      stroke.size / 2,
      0,
      Math.PI * 2
    );
    notesContext.fill();
  } else {
    notesContext.moveTo(firstPoint.x * boardWidth, firstPoint.y * boardHeight);
    stroke.points.slice(1).forEach((point) => {
      notesContext.lineTo(point.x * boardWidth, point.y * boardHeight);
    });
    notesContext.stroke();
  }

  notesContext.restore();
}

function resizeNotesCanvas() {
  updateNotesBoardLayout();
  const boardWidth = notesBoard.clientWidth;
  const boardHeight = notesBoard.clientHeight;
  if (boardWidth === 0 || boardHeight === 0) {
    return;
  }

  const pixelRatio = window.devicePixelRatio || 1;
  notesCanvas.width = Math.round(boardWidth * pixelRatio);
  notesCanvas.height = Math.round(boardHeight * pixelRatio);
  notesContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  notesContext.clearRect(0, 0, boardWidth, boardHeight);
  notesData.strokes.forEach((stroke) => drawSavedNotesStroke(stroke, boardWidth, boardHeight));
}

function renderNotesTextBoxes() {
  notesTextLayer.replaceChildren();

  notesData.textBoxes.forEach((text, index) => {
    const textBox = document.createElement("textarea");
    textBox.className = "notes-text-box";
    textBox.maxLength = 1000;
    textBox.value = text;
    textBox.setAttribute("aria-label", `Note text box ${index + 1}`);
    textBox.addEventListener("input", () => {
      markNotesTextChanged();
      notesData.textBoxes[index] = textBox.value;
      saveNotes();
    });
    textBox.addEventListener("focus", beginNotesTextEdit);
    textBox.addEventListener("blur", finishNotesTextEdit);
    notesTextLayer.append(textBox);
  });

  resizeNotesCanvas();
}

function setNotesMode(mode) {
  const isDrawingMode = mode === "drawing";
  if (isDrawingMode && isTextHighlightMode) {
    setTextHighlightMode(false);
  }
  notesDrawingMode.hidden = !isDrawingMode;
  notesAlignedMode.hidden = isDrawingMode;
  notesDrawModeButton.setAttribute("aria-pressed", String(isDrawingMode));
  notesAlignedModeButton.setAttribute("aria-pressed", String(!isDrawingMode));
  notesDrawModeButton.classList.toggle("is-active", isDrawingMode);
  notesAlignedModeButton.classList.toggle("is-active", !isDrawingMode);

  if (isDrawingMode) {
    requestAnimationFrame(resizeNotesCanvas);
  } else {
    notesAlignedEditor.focus();
  }
}

renderNotesTextBoxes();
updateNotesHistoryButtons();
notesButton.addEventListener("click", () => requestAnimationFrame(resizeNotesCanvas));
notesDrawModeButton.addEventListener("click", () => setNotesMode("drawing"));
notesAlignedModeButton.addEventListener("click", () => setNotesMode("aligned"));
notesAlignedEditor.addEventListener("input", () => {
  markNotesTextChanged();
  const editorContent = readAlignedEditorContent();
  const hasTooMuchText = editorContent.text.length > 10000;
  notesData.alignedText = editorContent.text.slice(0, 10000);
  notesData.alignedHighlights = mergeAlignedHighlights(
    editorContent.highlights
      .map((highlight) => ({
        start: highlight.start,
        end: Math.min(highlight.end, notesData.alignedText.length)
      }))
      .filter((highlight) => highlight.start < highlight.end)
  );
  if (hasTooMuchText) {
    renderAlignedEditor();
  }
  if (saveNotes() && hasTooMuchText) {
    notesSaveStatus.textContent = "Notes text is limited to 10,000 characters.";
  }
});
notesAlignedEditor.addEventListener("focus", beginNotesTextEdit);
notesAlignedEditor.addEventListener("blur", finishNotesTextEdit);

notesUndoButton.addEventListener("click", () => {
  restoreNotesHistory(notesUndoStack, notesRedoStack, "Undid the last Notes change.");
});
notesRedoButton.addEventListener("click", () => {
  restoreNotesHistory(notesRedoStack, notesUndoStack, "Redid the last Notes change.");
});

function insertAlignedPlainText(text) {
  const selection = window.getSelection();
  if (
    selection === null ||
    selection.rangeCount === 0 ||
    !notesAlignedEditor.contains(selection.anchorNode)
  ) {
    return;
  }

  const range = selection.getRangeAt(0);
  range.deleteContents();
  const textNode = document.createTextNode(text);
  range.insertNode(textNode);
  range.setStart(textNode, textNode.length);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  notesAlignedEditor.dispatchEvent(new Event("input", { bubbles: true }));
}

notesAlignedEditor.addEventListener("paste", (event) => {
  if (isTextHighlightMode) {
    event.preventDefault();
    return;
  }

  const pastedText = event.clipboardData?.getData("text/plain");
  if (typeof pastedText !== "string") {
    return;
  }

  event.preventDefault();
  insertAlignedPlainText(pastedText);
});
notesAlignedEditor.addEventListener("drop", (event) => {
  event.preventDefault();
});

notesHighlightButton.addEventListener("click", () => {
  setTextHighlightMode(!isTextHighlightMode);
});

notesAlignedEditor.addEventListener("beforeinput", (event) => {
  if (isTextHighlightMode) {
    event.preventDefault();
  }
});

notesAlignedEditor.addEventListener("keydown", (event) => {
  if (isTextHighlightMode) {
    event.preventDefault();
    return;
  }

  if (event.key === "Enter") {
    event.preventDefault();
    insertAlignedPlainText("\n");
  }
});

notesAlignedEditor.addEventListener("pointerdown", (event) => {
  if (
    !isTextHighlightMode ||
    (event.pointerType === "mouse" && event.button !== 0)
  ) {
    return;
  }

  event.preventDefault();
  const offset = getAlignedTextOffsetAtPoint(event.clientX, event.clientY);
  if (offset === null) {
    notesSaveStatus.textContent = "Drag directly over the text to highlight it.";
    return;
  }

  finishNotesTextEdit();
  activeNotesHighlightBaseline = cloneNotesData();
  activeNotesHighlightChanged = false;
  previousNotesHighlightOffset = offset;
  activeNotesHighlightPointerId = event.pointerId;
  notesAlignedEditor.setPointerCapture(event.pointerId);
  addAlignedHighlightBetweenOffsets(offset, offset);
});

notesAlignedEditor.addEventListener("pointermove", (event) => {
  if (event.pointerId !== activeNotesHighlightPointerId) {
    return;
  }

  event.preventDefault();
  const offset = getAlignedTextOffsetAtPoint(event.clientX, event.clientY);
  if (offset === null) {
    previousNotesHighlightOffset = null;
    return;
  }

  if (previousNotesHighlightOffset === null) {
    addAlignedHighlightBetweenOffsets(offset, offset);
  } else {
    addAlignedHighlightBetweenOffsets(previousNotesHighlightOffset, offset);
  }
  previousNotesHighlightOffset = offset;
});

function finishTextHighlightStroke(event) {
  if (event.pointerId !== activeNotesHighlightPointerId) {
    return;
  }

  activeNotesHighlightPointerId = null;
  activeNotesHighlightBaseline = null;
  previousNotesHighlightOffset = null;
  const changed = activeNotesHighlightChanged;
  activeNotesHighlightChanged = false;

  if (changed && saveNotes()) {
    notesSaveStatus.textContent = "Text highlighted.";
  }
}

notesAlignedEditor.addEventListener("pointerup", finishTextHighlightStroke);
notesAlignedEditor.addEventListener("pointercancel", finishTextHighlightStroke);

notesAddTextButton.addEventListener("click", () => {
  recordNotesUndoStep();
  notesData.textBoxes.push("");
  renderNotesTextBoxes();
  notesTextLayer.lastElementChild.focus();
  saveNotes();
});

notesClearButton.addEventListener("click", () => {
  isConfirmingNotesClear = !isConfirmingNotesClear;
  notesClearButton.textContent = isConfirmingNotesClear ? "Cancel" : "Clear all notes";
  notesConfirmClearButton.hidden = !isConfirmingNotesClear;
  notesConfirmClearButton.disabled = !isConfirmingNotesClear;
  notesSaveStatus.textContent = isConfirmingNotesClear
    ? "Clear all drawings, text boxes, and aligned notes?"
    : "Clear cancelled.";
});

notesConfirmClearButton.addEventListener("click", () => {
  if (!isConfirmingNotesClear) {
    return;
  }

  if (isTextHighlightMode) {
    setTextHighlightMode(false);
  }
  recordNotesUndoStep();
  notesData = { ...emptyNotes, strokes: [], textBoxes: [] };
  renderAlignedEditor();
  notesBoard.style.height = `${notesData.boardHeight}px`;
  renderNotesTextBoxes();
  isConfirmingNotesClear = false;
  notesClearButton.textContent = "Clear all notes";
  notesConfirmClearButton.hidden = true;
  notesConfirmClearButton.disabled = true;

  if (saveNotes()) {
    notesSaveStatus.textContent = "All notes cleared.";
  }
});

function getNotesPoint(event) {
  const bounds = notesBoard.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
    y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height))
  };
}

function drawNotesSegment(stroke, startPoint, endPoint) {
  const boardWidth = notesBoard.clientWidth;
  const boardHeight = notesBoard.clientHeight;
  notesContext.save();
  notesContext.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
  notesContext.globalAlpha = stroke.tool === "highlighter" ? 0.3 : 1;
  notesContext.strokeStyle = stroke.colour;
  notesContext.fillStyle = stroke.colour;
  notesContext.lineWidth = stroke.size;
  notesContext.lineCap = "round";
  notesContext.lineJoin = "round";
  notesContext.beginPath();

  if (startPoint.x === endPoint.x && startPoint.y === endPoint.y) {
    notesContext.arc(
      startPoint.x * boardWidth,
      startPoint.y * boardHeight,
      stroke.size / 2,
      0,
      Math.PI * 2
    );
    notesContext.fill();
  } else {
    notesContext.moveTo(startPoint.x * boardWidth, startPoint.y * boardHeight);
    notesContext.lineTo(endPoint.x * boardWidth, endPoint.y * boardHeight);
    notesContext.stroke();
  }

  notesContext.restore();
}

notesCanvas.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) {
    return;
  }

  event.preventDefault();
  const point = getNotesPoint(event);
  recordNotesUndoStep();
  activeNotesPointerId = event.pointerId;
  activeNotesStroke = {
    tool: notesBrush.value,
    colour: notesColour.value,
    size: Number(notesBrushSize.value),
    points: [point]
  };
  notesData.strokes.push(activeNotesStroke);
  notesCanvas.setPointerCapture(event.pointerId);
  drawNotesSegment(activeNotesStroke, point, point);
});

notesCanvas.addEventListener("pointermove", (event) => {
  if (activeNotesStroke === null || event.pointerId !== activeNotesPointerId) {
    return;
  }

  event.preventDefault();
  const point = getNotesPoint(event);
  const previousPoint = activeNotesStroke.points[activeNotesStroke.points.length - 1];
  activeNotesStroke.points.push(point);
  drawNotesSegment(activeNotesStroke, previousPoint, point);
});

function finishNotesStroke(event) {
  if (activeNotesStroke === null || event.pointerId !== activeNotesPointerId) {
    return;
  }

  activeNotesStroke = null;
  activeNotesPointerId = null;
  saveNotes();
}

notesCanvas.addEventListener("pointerup", finishNotesStroke);
notesCanvas.addEventListener("pointercancel", finishNotesStroke);
renderAlignedEditor();
window.addEventListener("resize", resizeNotesCanvas);

const todoList = document.querySelector("#todo-list");
const addTodoButton = document.querySelector("#add-todo-button");
const removeTasksButton = document.querySelector("#remove-tasks-button");
const confirmRemoveButton = document.querySelector("#confirm-remove-button");
const todoSaveStatus = document.querySelector("#todo-save-status");
const todoStorageKey = "schedule-todo-items";
const MAX_TODO_TASKS = 50;
const MAX_TODO_WORDS = 100;
const MAX_TODO_CHARACTERS = 500;

function getTodoWordCount(text) {
  const trimmedText = text.trim();
  return trimmedText === "" ? 0 : trimmedText.split(/\s+/).length;
}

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
    todoSaveStatus.textContent = todoItems.length >= MAX_TODO_TASKS
      ? `To-do list limit reached (${MAX_TODO_TASKS} tasks). Remove a task before adding another.`
      : "";
  } catch (error) {
    console.error("Could not save the to-do list.", error);
    todoSaveStatus.textContent = "Could not save your list on this device.";
  }

  renderTaskSummary();
}

function renderTodoItems() {
  todoList.replaceChildren();
  addTodoButton.disabled = todoItems.length >= MAX_TODO_TASKS;
  if (addTodoButton.disabled && todoSaveStatus.textContent === "") {
    todoSaveStatus.textContent =
      `To-do list limit reached (${MAX_TODO_TASKS} tasks). Remove a task before adding another.`;
  }
  if (
    todoSaveStatus.textContent === "" &&
    todoItems.some((item) =>
      item.text.length > MAX_TODO_CHARACTERS ||
      getTodoWordCount(item.text) > MAX_TODO_WORDS
    )
  ) {
    todoSaveStatus.textContent =
      "A saved task is over the new limit. Shorten it before adding more text.";
  }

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
    input.maxLength = MAX_TODO_CHARACTERS;
    input.value = item.text;
    input.setAttribute("aria-label", `Task ${index + 1}`);
    let previousText = item.text;
    input.addEventListener("input", () => {
      const currentText = input.value;
      const previousWordCount = getTodoWordCount(previousText);
      const currentWordCount = getTodoWordCount(currentText);
      const exceedsLimit =
        currentText.length > MAX_TODO_CHARACTERS ||
        currentWordCount > MAX_TODO_WORDS;
      const isReducingOverLimitText =
        (previousText.length > MAX_TODO_CHARACTERS ||
          previousWordCount > MAX_TODO_WORDS) &&
        currentText.length <= previousText.length &&
        currentWordCount <= previousWordCount &&
        (currentText.length < previousText.length ||
          currentWordCount < previousWordCount);

      if (exceedsLimit && !isReducingOverLimitText) {
        input.value = previousText;
        todoSaveStatus.textContent = currentText.length > MAX_TODO_CHARACTERS
          ? `Each task can have up to ${MAX_TODO_CHARACTERS} characters.`
          : `Each task can have up to ${MAX_TODO_WORDS} words.`;
        return;
      }

      todoItems[index].text = currentText;
      previousText = currentText;
      saveTodoItems();
      if (currentText.length > MAX_TODO_CHARACTERS) {
        todoSaveStatus.textContent =
          "Shorten this saved task to the 500-character limit before adding text.";
      } else if (currentWordCount > MAX_TODO_WORDS) {
        todoSaveStatus.textContent =
          "Shorten this saved task to the 100-word limit before adding text.";
      } else if (currentText.length === MAX_TODO_CHARACTERS) {
        todoSaveStatus.textContent =
          `Each task can have up to ${MAX_TODO_CHARACTERS} characters.`;
      }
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
  if (todoItems.length >= MAX_TODO_TASKS) {
    addTodoButton.disabled = true;
    todoSaveStatus.textContent =
      `To-do list limit reached (${MAX_TODO_TASKS} tasks). Remove a task before adding another.`;
    return;
  }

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
const calendarPanelCloseButton = document.querySelector("#calendar-panel-close");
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
      const remindersSection = document.querySelector("#reminders-section");
      const reminderTimeInput = document.querySelector("#reminder-time");
      const reminderTaskInput = document.querySelector("#reminder-task");
      const reminderToggle = document.querySelector("#reminder-toggle");
      const reminderStatus = document.querySelector("#reminder-status");
      const reminderPopup = document.querySelector("#reminder-popup");
      const reminderPopupTask = document.querySelector("#reminder-popup-task");
      const reminderDismiss = document.querySelector("#reminder-dismiss");
      const reminderStorageKey = "schedule-reminder-settings";
      const emptyReminderSettings = { time: "", taskName: "", enabled: false, scheduledAt: null };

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
          const hasValidTaskName =
            settings.taskName === undefined || typeof settings.taskName === "string";
          const hasValidSchedule =
            settings.scheduledAt === null ||
            (typeof settings.scheduledAt === "string" &&
              Number.isFinite(new Date(settings.scheduledAt).getTime()));

          if (
            typeof settings.enabled !== "boolean" ||
            !hasValidTime ||
            !hasValidTaskName ||
            !hasValidSchedule
          ) {
            throw new Error("Saved reminder settings have an invalid format.");
          }

          return {
            time: settings.time,
            taskName: settings.taskName || "",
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
          : "Set reminder";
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
        reminderPopupTask.textContent = reminderSettings.taskName;
        reminderDismiss.focus();
        disableReminder("Your reminder popped up and was turned off.");
      }

      reminderTimeInput.value = reminderSettings.time;
      reminderTaskInput.value = reminderSettings.taskName;
      updateReminderButton();
      updateReminderClock();
      setInterval(updateReminderClock, 1000);
      setInterval(checkReminderTime, 1000);

      if (reminderSettings.enabled) {
        const scheduledTime = new Date(reminderSettings.scheduledAt).getTime();

        if (reminderSettings.taskName.trim() === "") {
          disableReminder("Add a task name before setting a reminder.");
        } else if (scheduledTime <= Date.now()) {
          disableReminder("The reminder time passed while the app was closed. Set it again to choose a new time.");
        }
      }

      reminderDismiss.addEventListener("click", () => {
        reminderPopup.hidden = true;
        document.querySelector("#reminders-button").focus();
      });

      function updateReminderTime(statusMessage) {
        reminderSettings.time = reminderTimeInput.value;

        if (reminderSettings.enabled) {
          if (reminderSettings.time === "") {
            disableReminder("Choose a time before setting the reminder.");
            return;
          }

          reminderSettings.scheduledAt = getNextReminderDate(reminderSettings.time).toISOString();
          reminderStatus.textContent = "Reminder time updated.";
        }

        if (saveReminderSettings() && statusMessage) {
          reminderStatus.textContent = statusMessage;
        }
      }

      reminderTimeInput.addEventListener("change", () => {
        updateReminderTime();
      });

      document.addEventListener("keydown", (event) => {
        if (
          remindersSection.hidden ||
          (event.key !== "1" && event.key !== "2") ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.repeat
        ) {
          return;
        }

        const activeElement = document.activeElement;
        if (
          activeElement instanceof HTMLElement &&
          activeElement.matches("input, textarea, select, [contenteditable='true']")
        ) {
          return;
        }

        event.preventDefault();

        if (reminderTimeInput.value === "") {
          reminderStatus.textContent = "Choose a time first, then press 1 for AM or 2 for PM.";
          reminderTimeInput.focus();
          return;
        }

        const [currentHour, minutes] = reminderTimeInput.value.split(":").map(Number);
        const selectedHour = event.key === "1"
          ? currentHour % 12
          : (currentHour % 12) + 12;
        reminderTimeInput.value = `${String(selectedHour).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
        updateReminderTime(`Reminder time set to ${event.key === "1" ? "AM" : "PM"}.`);
      });

      reminderTaskInput.addEventListener("input", () => {
        reminderSettings.taskName = reminderTaskInput.value;

        if (reminderSettings.enabled && reminderSettings.taskName.trim() === "") {
          disableReminder("Add a task name before setting a reminder.");
          return;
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

        if (reminderTaskInput.value.trim() === "") {
          reminderStatus.textContent = "Enter a task name first.";
          reminderTaskInput.focus();
          return;
        }

        reminderSettings.time = reminderTimeInput.value;
        reminderSettings.taskName = reminderTaskInput.value.trim();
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

calendarPanelCloseButton.addEventListener("click", () => {
  calendarDayPanel.hidden = true;
  calendarLayout.classList.remove("has-selected-day");
  calendarGrid.querySelector('.calendar-day[aria-pressed="true"]')?.focus();
});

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
const taskCompletionEmojis = [
  "🍎", "🍓", "🍕", "🍩", "🍪", "🍉", "😊", "😄", "🥳", "🤗"
];
let wereAllTasksCompleted = false;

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
  const taskSummaryMessage = document.querySelector("#task-summary-message");
  const taskSummaryEmoji = document.querySelector("#task-summary-emoji");
  const hasAnyTasks =
    todoItems.some((item) => item.text.trim() !== "") ||
    Object.values(calendarEntries).some((tasks) => tasks.length > 0) ||
    timetableRows.some((row) =>
      row.cells.some((cell) => cell.text.trim() !== "")
    );
  const areAllTasksCompleted = summaryTasks.length === 0 && hasAnyTasks;
  taskSummaryList.replaceChildren();

  taskSummaryMessage.textContent = hasAnyTasks
    ? "All tasks completed"
    : "No tasks to complete";
  taskSummaryEmpty.classList.toggle("is-completed", areAllTasksCompleted);
  taskSummaryEmoji.hidden = !areAllTasksCompleted;

  if (areAllTasksCompleted && !wereAllTasksCompleted) {
    const availableEmojis = taskCompletionEmojis.filter(
      (emoji) => emoji !== taskSummaryEmoji.textContent
    );
    taskSummaryEmoji.textContent =
      availableEmojis[Math.floor(Math.random() * availableEmojis.length)];
  }

  summaryTasks.forEach((task) => {
    const listItem = document.createElement("li");
    listItem.textContent = task;
    taskSummaryList.append(listItem);
  });

  taskSummaryEmpty.hidden = summaryTasks.length > 0;
  wereAllTasksCompleted = areAllTasksCompleted;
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
