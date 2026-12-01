/* Door logic: opening, the content sheet, progress and countdown. */
(function () {
  "use strict";

  const { el } = window.Games;
  const data = JSON.parse(document.getElementById("calendar-data").textContent);
  const settings = data.settings;
  const doors = new Map(data.doors.map((d) => [d.day, d]));
  const SPECIAL = { 24: "engagement", 25: "christmas", 26: "wedding" };

  /* ---------- storage (localStorage can throw in Private Browsing) ---------- */

  const PREFIX = "winter-house:";
  function load(name) {
    try {
      return new Set(JSON.parse(localStorage.getItem(PREFIX + name) || "[]"));
    } catch (e) {
      return new Set();
    }
  }
  const sets = { opened: load("opened"), redeemed: load("redeemed"), scratched: load("scratched"), solved: load("solved") };
  const store = {
    has: (name, value) => sets[name].has(value),
    add(name, value) {
      sets[name].add(value);
      try { localStorage.setItem(PREFIX + name, JSON.stringify([...sets[name]])); } catch (e) { /* not saved */ }
    },
    clear() {
      for (const name of Object.keys(sets)) {
        sets[name].clear();
        try { localStorage.removeItem(PREFIX + name); } catch (e) { /* ignore */ }
      }
    },
  };

  /* ---------- dates ---------- */

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  const today = startOfDay(new Date());

  // MVP: lock_by_date is false, so every door opens. The final version will
  // encrypt each day's content instead of relying on this client-side check.
  function isUnlocked(day) {
    if (!settings.lock_by_date) return true;
    return today >= new Date(settings.year, 11, day);
  }

  function ordinal(n) {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function renderCountdown() {
    const target = document.getElementById("countdown");
    const year = settings.year;
    const milestones = [];
    if (settings.engagement_date) {
      const years = year - Number(String(settings.engagement_date).slice(0, 4));
      milestones.push({ date: new Date(year, 11, 24), label: `our ${ordinal(years)} engagement anniversary 💍` });
    }
    if (settings.wedding_date) {
      const years = year - Number(String(settings.wedding_date).slice(0, 4));
      milestones.push({ date: new Date(year, 11, 26), label: `our ${ordinal(years)} wedding anniversary ❤️` });
    }
    const next = milestones.find((m) => m.date >= today);
    if (!next) { target.textContent = "Thank you for the best year of my life ❤️"; return; }
    const days = Math.round((next.date - today) / 86400000);
    target.textContent = days === 0
      ? `Today is ${next.label}`
      : `${days} ${days === 1 ? "day" : "days"} until ${next.label}`;
  }

  /* ---------- house ---------- */

  const doorButtons = [...document.querySelectorAll(".door")];

  function renderProgress() {
    const count = sets.opened.size;
    document.getElementById("progress").textContent =
      count === doors.size ? "Every window is open. Merry Christmas! 🎄" : `${count} of ${doors.size} windows opened`;
  }

  function markOpenedWithoutAnimation() {
    const house = document.querySelector(".house");
    house.classList.add("no-anim");
    for (const button of doorButtons) {
      if (store.has("opened", Number(button.dataset.day))) button.classList.add("is-open");
    }
    requestAnimationFrame(() => requestAnimationFrame(() => house.classList.remove("no-anim")));
  }

  let toastTimer = null;
  function toast(message) {
    const node = document.getElementById("toast");
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (node.hidden = true), 2600);
  }

  function centerOf(node) {
    const r = node.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }

  function onDoorTap(button) {
    const day = Number(button.dataset.day);
    if (!isUnlocked(day)) {
      button.classList.remove("is-locked");
      void button.offsetWidth;
      button.classList.add("is-locked");
      toast(`Patience, my love! This one opens on ${day} December. 🎄`);
      return;
    }
    if (button.classList.contains("is-open")) {
      openSheet(day, button);
      return;
    }
    button.classList.add("is-open");
    store.add("opened", day);
    renderProgress();
    const [x, y] = centerOf(button);
    window.Effects.confetti(x, y, { count: SPECIAL[day] ? 140 : 50, hearts: !!SPECIAL[day] });
    setTimeout(() => openSheet(day, button), window.Effects.reducedMotion ? 0 : 750);
  }

  /* ---------- sheet ---------- */

  const modal = document.getElementById("modal");
  const sheet = modal.querySelector(".sheet");
  const body = document.getElementById("sheet-body");
  let returnFocus = null;

  function paragraphs(text) {
    return String(text || "").trim().split(/\n+/).filter(Boolean).map((line) => el("p", { text: line }));
  }

  function picture(src, alt) {
    return el("figure", { class: "polaroid" }, el("img", { src, alt: alt || "", loading: "lazy", decoding: "async" }));
  }

  function celebrate(day) {
    const r = sheet.getBoundingClientRect();
    window.Effects.confetti(r.left + r.width / 2, r.top + 40, { count: 120, hearts: !!SPECIAL[day] });
  }

  const RENDERERS = {
    message(door) {
      return [door.image && picture(door.image, door.title), ...paragraphs(door.text),
        door.signature && el("p", { class: "signature", text: `${door.signature}, ${settings.from_name}` })];
    },
    photo(door) {
      return [picture(door.image, door.title), ...paragraphs(door.text)];
    },
    video(door) {
      const media = door.video
        ? el("video", { src: door.video, poster: door.poster, controls: "", playsinline: "", preload: "metadata" })
        : el("img", { src: door.poster, alt: "Video placeholder" });
      return [el("figure", { class: "polaroid" }, media), ...paragraphs(door.text),
        !door.video && el("p", { class: "video-note", text: "(Your real video clip will play here.)" })];
    },
    voucher(door) {
      const ticket = el("div", { class: "ticket" },
        el("div", { class: "ticket-label", text: "This voucher is good for" }),
        el("p", { class: "ticket-what", text: door.voucher }),
        door.fine_print && el("p", { class: "ticket-fine", text: door.fine_print }));
      const key = `voucher-${door.day}`;
      const stamp = () => ticket.append(el("span", { class: "stamp", text: "Redeemed" }));
      const button = el("button", { class: "btn btn--block", type: "button", text: "Redeem now ❤️" });
      button.addEventListener("click", () => {
        store.add("redeemed", key);
        stamp();
        button.remove();
        celebrate(door.day);
      });
      if (store.has("redeemed", key)) stamp();
      return [...paragraphs(door.text), ticket, !store.has("redeemed", key) && button];
    },
  };

  function renderDoor(door) {
    body.replaceChildren();
    sheet.classList.toggle("sheet--special", !!SPECIAL[door.day]);
    body.append(
      el("span", { class: "day-badge", text: `December ${door.day}` }),
      el("h2", { id: "sheet-title", text: door.title }),
    );
    const game = window.Games[door.type];
    if (RENDERERS[door.type]) {
      body.append(...RENDERERS[door.type](door).filter(Boolean));
    } else if (game) {
      if (door.image) body.append(picture(door.image, door.title));
      body.append(...paragraphs(door.text));
      game(body, door, { onWin: () => celebrate(door.day), store });
    }
  }

  function openSheet(day, button) {
    returnFocus = button;
    modal.hidden = false;
    document.documentElement.classList.add("modal-open");
    body.scrollTop = 0;
    renderDoor(doors.get(day));
    modal.querySelector(".sheet-close").focus({ preventScroll: true });
    if (SPECIAL[day]) setTimeout(() => celebrate(day), 350);
  }

  function closeSheet() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.documentElement.classList.remove("modal-open");
    body.querySelectorAll("video").forEach((v) => v.pause());
    body.replaceChildren();
    if (returnFocus) returnFocus.focus({ preventScroll: true });
  }

  /* ---------- wire up ---------- */

  doorButtons.forEach((button) => button.addEventListener("click", () => onDoorTap(button)));
  modal.addEventListener("click", (event) => {
    if (event.target.closest("[data-close]")) closeSheet();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSheet();
  });

  const reset = document.getElementById("reset");
  if (reset) {
    reset.addEventListener("click", () => {
      store.clear();
      doorButtons.forEach((b) => b.classList.remove("is-open"));
      renderProgress();
      toast("All windows closed again.");
    });
  }

  window.Effects.startSnow(document.getElementById("snow"));
  window.Effects.setupMusic(document.getElementById("music"), settings.music);
  markOpenedWithoutAnimation();
  renderCountdown();
  renderProgress();
})();
