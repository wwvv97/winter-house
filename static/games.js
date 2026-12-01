/* Mini-games rendered inside a door's sheet. Exposes window.Games.
 * Each game: (container, door, { onWin, store }) */
(function () {
  "use strict";

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    for (const child of children) if (child) node.append(child);
    return node;
  }

  function reward(container, text) {
    if (text) container.append(el("div", { class: "reward", text }));
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- quiz ---------- */

  function quiz(container, door, { onWin }) {
    const questions = door.questions;
    let index = 0;
    let score = 0;
    const box = el("div");
    container.append(box);

    function show() {
      box.replaceChildren();
      if (index >= questions.length) {
        box.append(el("p", { class: "quiz-q", text: `You got ${score} of ${questions.length} right!` }));
        box.append(el("p", { text: score === questions.length ? "Perfect score. Of course you did. 💕" : "Close enough, I still love you. 😄" }));
        reward(box, door.reward);
        onWin();
        return;
      }
      const q = questions[index];
      box.append(el("p", { class: "quiz-step", text: `Question ${index + 1} of ${questions.length}` }));
      box.append(el("p", { class: "quiz-q", text: q.q }));
      const options = el("div", { class: "quiz-options" });
      q.options.forEach((label, i) => {
        options.append(el("button", {
          class: "quiz-opt",
          type: "button",
          text: label,
          onclick: () => answer(i, options),
        }));
      });
      box.append(options);
    }

    function answer(choice, options) {
      const buttons = [...options.children];
      buttons.forEach((b) => (b.disabled = true));
      const correct = questions[index].answer;
      buttons[correct].classList.add("is-right");
      if (choice === correct) score++;
      else buttons[choice].classList.add("is-wrong");
      setTimeout(() => { index++; show(); }, 1100);
    }

    show();
  }

  /* ---------- riddle ---------- */

  function normalize(text) {
    return text
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/^(a|an|the|my|our)\s+/, "")
      .replace(/[^a-z0-9]/g, "");
  }

  function riddle(container, door, { onWin, store }) {
    const key = `riddle-${door.day}`;
    const accepted = door.answers.map((a) => normalize(String(a)));
    let misses = 0;

    container.append(el("p", { class: "riddle-text", text: door.riddle }));
    const result = el("div");

    function solved(showAnswer) {
      form.remove();
      if (showAnswer) result.append(el("p", { text: `The answer was: ${door.answers[0]}` }));
      else result.append(el("p", { class: "quiz-q", text: "Yes! You got it! 🎉" }));
      reward(result, door.reward);
      store.add("solved", key);
      onWin();
    }

    const input = el("input", {
      class: "riddle-input",
      type: "text",
      placeholder: "Your answer…",
      autocomplete: "off",
      autocapitalize: "off",
      enterkeyhint: "done",
      "aria-label": "Your answer",
    });
    const feedback = el("p", { class: "riddle-feedback", "aria-live": "polite" });
    const actions = el("div", { class: "btn-row" });
    const form = el("form", {
      onsubmit: (event) => {
        event.preventDefault();
        if (accepted.includes(normalize(input.value))) return solved(false);
        misses++;
        input.classList.remove("is-wrong");
        void input.offsetWidth; // restart the shake animation
        input.classList.add("is-wrong");
        feedback.textContent = misses === 1 ? "Not quite… try again!" : "Hmm, still no. 🤔";
        if (misses >= 3 && !actions.querySelector("[data-reveal]")) {
          actions.append(el("button", {
            class: "btn btn--ghost", type: "button", "data-reveal": "", text: "Show me",
            onclick: () => solved(true),
          }));
        }
      },
    }, input, feedback, actions);

    actions.append(el("button", { class: "btn", type: "submit", text: "Check" }));
    if (door.hint) {
      actions.append(el("button", {
        class: "btn btn--ghost", type: "button", text: "Hint",
        onclick: (event) => {
          event.currentTarget.replaceWith(el("p", { class: "hint", text: `Hint: ${door.hint}` }));
        },
      }));
    }

    container.append(form, result);
    if (store.has("solved", key)) solved(false);
  }

  /* ---------- scratch card ---------- */

  function scratch(container, door, { onWin, store }) {
    const key = `scratch-${door.day}`;
    const card = el("div", { class: "scratch" });
    const prize = el("div", { class: "scratch-prize", text: door.prize });
    const canvas = el("canvas", { "aria-label": "Scratch card: rub to reveal" });
    card.append(prize, canvas);
    container.append(card);

    if (store.has("scratched", key)) {
      canvas.remove();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ctx = canvas.getContext("2d");
    let drawing = false;
    let strokes = 0;
    let done = false;
    let last = null;

    // Size after layout: the sheet has to be visible first.
    requestAnimationFrame(() => {
      const { width, height } = card.getBoundingClientRect();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.scale(dpr, dpr);
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#d4a534");
      grad.addColorStop(0.5, "#f7df8f");
      grad.addColorStop(1, "#b9861f");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      for (let i = 0; i < 60; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * width, Math.random() * height, Math.random() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#7a5410";
      ctx.font = "700 22px Nunito, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✨ Scratch here ✨", width / 2, height / 2);
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 38;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    });

    function point(event) {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function clearedRatio() {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let clear = 0;
      let total = 0;
      for (let i = 3; i < data.length; i += 4 * 24) {
        total++;
        if (data[i] === 0) clear++;
      }
      return clear / total;
    }

    function finish() {
      done = true;
      canvas.classList.add("is-done");
      store.add("scratched", key);
      onWin();
    }

    canvas.addEventListener("pointerdown", (event) => {
      if (done) return;
      drawing = true;
      last = point(event);
      canvas.setPointerCapture(event.pointerId);
      ctx.beginPath();
      ctx.arc(last.x, last.y, 19, 0, Math.PI * 2);
      ctx.fill();
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!drawing || done) return;
      const p = point(event);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
      if (++strokes % 12 === 0 && clearedRatio() > 0.5) finish();
    });
    const stop = () => {
      drawing = false;
      if (!done && clearedRatio() > 0.5) finish();
    };
    canvas.addEventListener("pointerup", stop);
    canvas.addEventListener("pointercancel", stop);
  }

  /* ---------- memory match ---------- */

  function memory(container, door, { onWin }) {
    const deck = shuffle([...door.pairs, ...door.pairs]);
    let first = null;
    let lock = false;
    let moves = 0;
    let matched = 0;

    const movesLabel = el("span", { text: "Moves: 0" });
    const pairsLabel = el("span", { text: `Pairs: 0 / ${door.pairs.length}` });
    container.append(el("p", { text: "Find all the matching pairs." }));
    container.append(el("div", { class: "memory-stats" }, movesLabel, pairsLabel));
    const grid = el("div", { class: "memory-grid" });
    const result = el("div");
    container.append(grid, result);

    deck.forEach((symbol) => {
      const card = el("button", { class: "card", type: "button", "aria-label": "Hidden card" },
        el("span", { class: "card-inner" },
          el("span", { class: "card-face card-back", text: "★" }),
          el("span", { class: "card-face card-front", text: symbol })));
      card.dataset.symbol = symbol;
      card.addEventListener("click", () => flip(card));
      grid.append(card);
    });

    function flip(card) {
      if (lock || card === first || card.classList.contains("is-matched")) return;
      card.classList.add("is-flipped");
      card.setAttribute("aria-label", card.dataset.symbol);
      if (!first) { first = card; return; }
      moves++;
      movesLabel.textContent = `Moves: ${moves}`;
      if (first.dataset.symbol === card.dataset.symbol) {
        first.classList.add("is-matched");
        card.classList.add("is-matched");
        first = null;
        matched++;
        pairsLabel.textContent = `Pairs: ${matched} / ${door.pairs.length}`;
        if (matched === door.pairs.length) {
          result.append(el("p", { class: "quiz-q", text: `All matched in ${moves} moves! 🎉` }));
          reward(result, door.reward);
          onWin();
        }
      } else {
        lock = true;
        const other = first;
        first = null;
        setTimeout(() => {
          for (const c of [other, card]) {
            c.classList.remove("is-flipped");
            c.setAttribute("aria-label", "Hidden card");
          }
          lock = false;
        }, 850);
      }
    }
  }

  window.Games = { quiz, riddle, scratch, memory, el };
})();
