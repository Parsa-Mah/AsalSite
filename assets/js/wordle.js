(function () {
  "use strict";

  const MAX_GUESSES = 6;
  const WORD_LENGTH = 5;
  const KEY_ROWS = [
    "AZERTYUIOP".split(""),
    "QSDFGHJKLM".split(""),
    ["BACKSPACE", "W", "X", "C", "V", "B", "N", "ENTER"],
  ];

  const boardEl = document.getElementById("wordle-board");
  const statusEl = document.getElementById("wordle-status");
  const keyboardEl = document.getElementById("wordle-keyboard");
  const newButton = document.getElementById("wordle-new");
  const actionsEl = newButton ? newButton.closest(".wordle-actions") : null;
  const data = window.AsalWordleWords;

  if (!boardEl || !statusEl || !keyboardEl || !newButton || !actionsEl) {
    return;
  }

  if (
    !data ||
    !Array.isArray(data.answers) ||
    !Array.isArray(data.guesses) ||
    data.answers.length === 0 ||
    data.guesses.length === 0
  ) {
    statusEl.hidden = false;
    statusEl.textContent = "La liste de mots n’a pas pu être chargée. Rechargez la page pour réessayer.";
    return;
  }

  const answers = data.answers;
  const guessSet = new Set(data.guesses);
  const spellings =
    data.spellings && typeof data.spellings === "object" ? data.spellings : Object.create(null);
  const keyButtons = new Map();
  const rows = [];

  let answer = "";
  let currentGuess = "";
  let guesses = [];
  let finished = false;
  let lastAnswer = "";

  function normalizeLetter(char) {
    return char
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();
  }

  function displayAnswer(word) {
    if (Object.prototype.hasOwnProperty.call(spellings, word)) {
      const spelling = spellings[word];
      if (typeof spelling === "string" && spelling) {
        return spelling;
      }
    }
    return word.toLowerCase();
  }

  function pickAnswer() {
    let next = answers[Math.floor(Math.random() * answers.length)];
    if (answers.length > 1) {
      let attempts = 0;
      while (next === lastAnswer && attempts < 8) {
        next = answers[Math.floor(Math.random() * answers.length)];
        attempts += 1;
      }
    }
    lastAnswer = next;
    return next;
  }

  function evaluateGuess(guess, target) {
    const states = new Array(WORD_LENGTH).fill("absent");
    const remaining = new Map();

    for (let i = 0; i < WORD_LENGTH; i += 1) {
      if (guess[i] === target[i]) {
        states[i] = "correct";
      } else {
        remaining.set(target[i], (remaining.get(target[i]) || 0) + 1);
      }
    }

    for (let i = 0; i < WORD_LENGTH; i += 1) {
      if (states[i] === "correct") {
        continue;
      }
      const letter = guess[i];
      const count = remaining.get(letter) || 0;
      if (count > 0) {
        states[i] = "present";
        remaining.set(letter, count - 1);
      }
    }

    return states;
  }

  function stateLabel(state) {
    if (state === "correct") {
      return "bien placée";
    }
    if (state === "present") {
      return "mal placée";
    }
    return "absente";
  }

  function describeWord(word, states) {
    return word
      .split("")
      .map((letter, index) => `${letter} ${stateLabel(states[index])}`)
      .join(", ");
  }

  function appendSrDetail(srDetail) {
    if (!srDetail) {
      return;
    }
    const detail = document.createElement("span");
    detail.className = "visually-hidden";
    detail.textContent = " " + srDetail;
    statusEl.appendChild(detail);
  }

  function setStatus(message, srDetail) {
    statusEl.textContent = "";
    statusEl.appendChild(document.createTextNode(message));
    appendSrDetail(srDetail);
  }

  function setAnswerStatus(prefix, displayWord, answerKey, suffix, srDetail) {
    statusEl.textContent = "";
    statusEl.appendChild(document.createTextNode(prefix));
    const link = document.createElement("a");
    link.href = `../dictionnaire/index.html?mot=${encodeURIComponent(answerKey)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = displayWord;
    link.setAttribute(
      "aria-label",
      `${displayWord} — ouvrir la définition dans un nouvel onglet`
    );
    statusEl.appendChild(link);
    statusEl.appendChild(document.createTextNode(suffix));
    appendSrDetail(srDetail);
  }

  function setRowLabel(rowIndex, label) {
    const row = rows[rowIndex];
    if (row) {
      row.rowEl.setAttribute("aria-label", label);
    }
  }

  function buildBoard() {
    for (let rowIndex = 0; rowIndex < MAX_GUESSES; rowIndex += 1) {
      const rowEl = document.createElement("li");
      rowEl.className = "wordle-row";
      rowEl.setAttribute("aria-label", `Essai ${rowIndex + 1} : vide`);
      const cells = [];
      for (let colIndex = 0; colIndex < WORD_LENGTH; colIndex += 1) {
        const tile = document.createElement("span");
        tile.className = "wordle-tile";
        tile.setAttribute("aria-hidden", "true");
        tile.dataset.state = "empty";
        rowEl.appendChild(tile);
        cells.push(tile);
      }
      boardEl.appendChild(rowEl);
      rows.push({ rowEl, cells });
    }
  }

  function buildKeyboard() {
    for (const keys of KEY_ROWS) {
      const rowEl = document.createElement("div");
      rowEl.className = "wordle-key-row";
      for (const key of keys) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "wordle-key";
        if (key === "ENTER") {
          button.dataset.key = "ENTER";
          button.textContent = "Valider";
          button.classList.add("wordle-key--wide");
          button.setAttribute("aria-label", "Valider le mot");
        } else if (key === "BACKSPACE") {
          button.dataset.key = "BACKSPACE";
          button.textContent = "Effacer";
          button.classList.add("wordle-key--wide");
          button.setAttribute("aria-label", "Effacer la dernière lettre");
        } else {
          button.dataset.key = key;
          button.textContent = key;
          button.setAttribute("aria-label", key);
          keyButtons.set(key, button);
        }
        rowEl.appendChild(button);
      }
      keyboardEl.appendChild(rowEl);
    }
  }

  function renderCurrentRow() {
    const row = rows[guesses.length];
    if (!row || finished) {
      return;
    }
    for (let i = 0; i < WORD_LENGTH; i += 1) {
      const tile = row.cells[i];
      const letter = currentGuess[i] || "";
      tile.textContent = letter;
      tile.dataset.state = letter ? "filled" : "empty";
    }
    setRowLabel(
      guesses.length,
      currentGuess ? `Essai ${guesses.length + 1}, saisie : ${currentGuess}` : `Essai ${guesses.length + 1} : vide`
    );
  }

  function applyCompletedRow(rowIndex, word, states) {
    const row = rows[rowIndex];
    for (let i = 0; i < WORD_LENGTH; i += 1) {
      const tile = row.cells[i];
      tile.textContent = word[i];
      tile.dataset.state = states[i];
    }
    setRowLabel(rowIndex, `Essai ${rowIndex + 1} : ${word} — ${describeWord(word, states)}`);
  }

  function updateKeyboard(word, states) {
    const priority = { absent: 1, present: 2, correct: 3 };
    for (let i = 0; i < WORD_LENGTH; i += 1) {
      const letter = word[i];
      const state = states[i];
      const button = keyButtons.get(letter);
      if (!button) {
        continue;
      }
      const current = button.dataset.state;
      if (!current || priority[state] > priority[current]) {
        button.dataset.state = state;
        button.setAttribute("aria-label", `${letter}, ${stateLabel(state)}`);
      }
    }
  }

  function shakeRow() {
    const row = rows[guesses.length];
    if (!row) {
      return;
    }
    row.rowEl.classList.remove("is-shaking");
    // Force a reflow so the animation can replay on repeated invalid guesses.
    void row.rowEl.offsetWidth;
    row.rowEl.classList.add("is-shaking");
  }

  function addLetter(letter) {
    if (finished || !/^[A-Z]$/.test(letter) || currentGuess.length >= WORD_LENGTH) {
      return;
    }
    currentGuess += letter;
    renderCurrentRow();
  }

  function deleteLetter() {
    if (finished || currentGuess.length === 0) {
      return;
    }
    currentGuess = currentGuess.slice(0, -1);
    renderCurrentRow();
  }

  function finishGame() {
    const focusWasInKeyboard = keyboardEl.contains(document.activeElement);
    finished = true;
    for (const button of keyboardEl.querySelectorAll("button")) {
      button.disabled = true;
    }
    newButton.classList.remove("button-ghost");
    if (focusWasInKeyboard) {
      newButton.focus();
    }
  }

  function submitGuess() {
    if (finished) {
      return;
    }
    if (currentGuess.length < WORD_LENGTH) {
      shakeRow();
      setStatus("Il manque des lettres\u00a0: proposez un mot de cinq lettres.");
      return;
    }
    if (!guessSet.has(currentGuess)) {
      shakeRow();
      setStatus(`«\u00a0${currentGuess}\u00a0» n’est pas dans la liste. Essayez un autre mot.`);
      return;
    }

    const states = evaluateGuess(currentGuess, answer);
    const word = currentGuess;
    const rowIndex = guesses.length;
    guesses.push({ word, states });
    applyCompletedRow(rowIndex, word, states);
    updateKeyboard(word, states);
    currentGuess = "";
    actionsEl.hidden = false;
    const evaluation = describeWord(word, states);

    if (word === answer) {
      const plural = guesses.length === 1 ? "essai" : "essais";
      const display = displayAnswer(answer);
      setAnswerStatus(
        "Bravo\u00a0! Vous avez trouvé «\u00a0",
        display,
        answer.toLowerCase(),
        `\u00a0» en ${guesses.length} ${plural}.`,
        `Résultat\u00a0: ${evaluation}.`
      );
      finishGame();
    } else if (guesses.length === MAX_GUESSES) {
      const display = displayAnswer(answer);
      setAnswerStatus(
        "Le mot était «\u00a0",
        display,
        answer.toLowerCase(),
        "\u00a0». Relancez une nouvelle partie pour réessayer.",
        `Dernier essai\u00a0: ${evaluation}.`
      );
      finishGame();
    } else {
      const remaining = MAX_GUESSES - guesses.length;
      const plural = remaining === 1 ? "essai" : "essais";
      setStatus(
        `Essai ${guesses.length}\u00a0sur\u00a0${MAX_GUESSES}. Il reste ${remaining} ${plural}.`,
        `Résultat\u00a0: ${evaluation}.`
      );
    }
  }

  function resetGame() {
    answer = pickAnswer();
    currentGuess = "";
    guesses = [];
    finished = false;
    actionsEl.hidden = true;
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];
      row.rowEl.classList.remove("is-shaking");
      row.rowEl.setAttribute("aria-label", `Essai ${rowIndex + 1} : vide`);
      for (const tile of row.cells) {
        tile.textContent = "";
        tile.dataset.state = "empty";
      }
    }
    for (const button of keyboardEl.querySelectorAll("button")) {
      button.disabled = false;
      if (button.dataset.key && button.dataset.key.length === 1) {
        delete button.dataset.state;
        button.setAttribute("aria-label", button.dataset.key);
      }
    }
    newButton.classList.add("button-ghost");
    setStatus("Proposez un premier mot de cinq lettres.");
  }

  function handleKey(key) {
    if (key === "ENTER") {
      submitGuess();
    } else if (key === "BACKSPACE") {
      deleteLetter();
    } else if (key.length === 1) {
      addLetter(key);
    }
  }

  buildBoard();
  buildKeyboard();
  boardEl.hidden = false;
  statusEl.hidden = false;
  keyboardEl.hidden = false;

  keyboardEl.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const button = event.target.closest("button[data-key]");
    if (!button || button.disabled) {
      return;
    }
    if (event.detail > 0 && button instanceof HTMLElement) {
      button.blur();
    }
    handleKey(button.dataset.key);
  });

  newButton.addEventListener("click", () => {
    resetGame();
    newButton.blur();
  });

  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.key === "Enter") {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("button, a, input, textarea, select, [contenteditable]")
      ) {
        return;
      }
      event.preventDefault();
      handleKey("ENTER");
    } else if (event.key === "Backspace") {
      event.preventDefault();
      handleKey("BACKSPACE");
    } else if (event.key.length === 1) {
      const letter = normalizeLetter(event.key);
      if (/^[A-Z]$/.test(letter)) {
        event.preventDefault();
        handleKey(letter);
      }
    }
  });

  resetGame();
})();
