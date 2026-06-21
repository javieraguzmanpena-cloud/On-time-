const dayNames = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado", "Domingo"];
const shortDays = ["Lun", "Mar", "Mie", "Jue", "Vie", "Sab", "Dom"];
const difficultyMap = {
  easy: { label: "Facil", factor: 0.85 },
  medium: { label: "Medio", factor: 1 },
  hard: { label: "Dificil", factor: 1.35 }
};
const priorityMap = {
  normal: { label: "Normal", factor: 1 },
  high: { label: "Alta", factor: 1.15 },
  urgent: { label: "Urgente", factor: 1.3 }
};
const typeLabels = {
  class: "Clase",
  work: "Trabajo",
  wellness: "Ocio o salud",
  personal: "Personal"
};
const defaultSettings = {
  dayStart: "07:30",
  dayEnd: "22:30",
  maxSession: 90,
  breakLength: 15,
  universityCommute: 35,
  notificationsEnabled: false,
  gentleMode: true
};

let state = loadState();
let currentWeek = getWeekStart(new Date());
let currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let currentPlan = [];
let activeView = "week";
let notificationTimers = [];

const els = {
  materialForm: document.querySelector("#materialForm"),
  routineForm: document.querySelector("#routineForm"),
  eventForm: document.querySelector("#eventForm"),
  settingsForm: document.querySelector("#settingsForm"),
  materialsList: document.querySelector("#materialsList"),
  routineList: document.querySelector("#routineList"),
  eventList: document.querySelector("#eventList"),
  weekCalendar: document.querySelector("#weekCalendar"),
  monthCalendar: document.querySelector("#monthCalendar"),
  calendarTitle: document.querySelector("#calendarTitle"),
  reminderList: document.querySelector("#reminderList"),
  materialCount: document.querySelector("#materialCount"),
  studyHours: document.querySelector("#studyHours"),
  routineCount: document.querySelector("#routineCount"),
  riskLevel: document.querySelector("#riskLevel"),
  notifyBtn: document.querySelector("#notifyBtn"),
  notifyStatus: document.querySelector("#notifyStatus"),
  toastShelf: document.querySelector("#toastShelf"),
  resetBtn: document.querySelector("#resetBtn"),
  weekViewBtn: document.querySelector("#weekViewBtn"),
  monthViewBtn: document.querySelector("#monthViewBtn"),
  monthTools: document.querySelector("#monthTools"),
  prevMonthBtn: document.querySelector("#prevMonthBtn"),
  nextMonthBtn: document.querySelector("#nextMonthBtn"),
  openMonthEvent: document.querySelector("#openMonthEvent")
};

bindOpenButton("openRoutine", "routineDialog");
bindOpenButton("openMaterial", "materialDialog");
bindOpenButton("openEvent", "eventDialog");
bindOpenButton("openSettings", "settingsDialog");

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => document.querySelector(`#${button.dataset.close}`).close());
});

els.weekViewBtn.addEventListener("click", () => setView("week"));
els.monthViewBtn.addEventListener("click", () => setView("month"));
els.prevMonthBtn.addEventListener("click", () => changeMonth(-1));
els.nextMonthBtn.addEventListener("click", () => changeMonth(1));
els.openMonthEvent.addEventListener("click", () => openEventForDate(currentMonth));
els.notifyBtn.addEventListener("click", toggleNotifications);
els.resetBtn.addEventListener("click", () => {
  if (!confirm("Quieres borrar los datos guardados y empezar de nuevo?")) return;
  state = { materials: [], routines: [], events: [], settings: { ...defaultSettings } };
  saveAndRender();
});

els.routineForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const start = value("#routineStart");
  const end = value("#routineEnd");
  if (!isValidTimeRange(start, end)) return alert("La hora de termino debe ser posterior al inicio.");

  state.routines.push({
    id: crypto.randomUUID(),
    name: value("#routineName"),
    day: Number(value("#routineDay")),
    type: value("#routineType"),
    start,
    end
  });

  els.routineForm.reset();
  setDefaultsAfterRoutine();
  closeDialog("routineDialog");
  saveAndRender();
});

els.eventForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const start = value("#eventStart");
  const end = value("#eventEnd");
  if (!isValidTimeRange(start, end)) return alert("La hora de termino debe ser posterior al inicio.");

  state.events.push({
    id: crypto.randomUUID(),
    name: value("#eventName"),
    date: value("#eventDate"),
    type: value("#eventType"),
    start,
    end
  });

  els.eventForm.reset();
  setDefaultsAfterEvent();
  closeDialog("eventDialog");
  saveAndRender();
});

els.materialForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = document.querySelector("#materialFile").files[0];
  const typedText = value("#materialText");
  const fileText = file ? await readFileAsText(file) : "";
  const content = [typedText, fileText].filter(Boolean).join("\n");
  const words = countWords(content);
  const pages = Math.max(1, Math.ceil(words / 500) || estimatePagesFromFile(file, typedText));
  const pace = Number(value("#studyPace"));
  const difficulty = value("#difficulty");
  const priority = value("#priority");
  const baseMinutes = pages * pace * difficultyMap[difficulty].factor * priorityMap[priority].factor;
  const totalMinutes = Math.ceil(baseMinutes * 1.65);

  state.materials.push({
    id: crypto.randomUUID(),
    course: value("#courseName"),
    fileName: file?.name || "Material descrito",
    words,
    pages,
    pace,
    difficulty,
    priority,
    deadline: value("#deadline"),
    totalMinutes,
    summaryMinutes: Math.ceil(totalMinutes * 0.38),
    reviewMinutes: Math.ceil(totalMinutes * 0.27),
    createdAt: new Date().toISOString()
  });

  els.materialForm.reset();
  setDefaultsAfterMaterial();
  closeDialog("materialDialog");
  saveAndRender();
});

els.settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.settings = readSettingsForm();
  closeDialog("settingsDialog");
  saveAndRender();
});

function bindOpenButton(buttonId, dialogId) {
  document.querySelector(`#${buttonId}`).addEventListener("click", () => {
    syncSettingsForm();
    primeDateFields();
    document.querySelector(`#${dialogId}`).showModal();
  });
}

function loadState() {
  const saved = localStorage.getItem("on-time-state-v2") || localStorage.getItem("on-time-state");
  if (!saved) return createInitialState();
  try {
    const parsed = JSON.parse(saved);
    return {
      materials: parsed.materials || [],
      routines: parsed.routines || parsed.activities || [],
      events: parsed.events || [],
      settings: { ...defaultSettings, ...(parsed.settings || {}) }
    };
  } catch {
    return createInitialState();
  }
}

function createInitialState() {
  return {
    materials: [],
    routines: [],
    events: [],
    settings: { ...defaultSettings }
  };
}

function saveAndRender() {
  localStorage.setItem("on-time-state-v2", JSON.stringify(state));
  syncSettingsForm();
  currentPlan = buildWeekSchedule(currentWeek);
  renderWeekCalendar();
  renderMonthCalendar();
  renderLists();
  renderSummary();
  renderReminders();
  updateNotificationButton();
  scheduleBrowserNotifications();
}

function setView(view) {
  activeView = view;
  els.weekViewBtn.classList.toggle("active", view === "week");
  els.monthViewBtn.classList.toggle("active", view === "month");
  els.weekCalendar.classList.toggle("hidden", view !== "week");
  els.monthCalendar.classList.toggle("hidden", view !== "month");
  els.monthTools.classList.toggle("hidden", view !== "month");
  renderCalendarTitle();
}

function changeMonth(amount) {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + amount, 1);
  renderMonthCalendar();
  renderCalendarTitle();
}

function openEventForDate(date) {
  primeDateFields();
  document.querySelector("#eventDate").value = formatInputDate(date);
  document.querySelector("#eventDialog").showModal();
}

function buildWeekSchedule(weekStart) {
  const settings = state.settings;
  const plan = Array.from({ length: 7 }, () => []);
  const startDay = toMinutes(settings.dayStart);
  const endDay = toMinutes(settings.dayEnd);
  const weekDates = getWeekDates(weekStart);

  state.routines.forEach((routine) => addTimedItem(plan, routine.day, routine, true));

  state.events.forEach((event) => {
    const day = weekDates.findIndex((date) => sameDate(date, parseLocalDate(event.date)));
    if (day >= 0) addTimedItem(plan, day, event, false);
  });

  addUniversityCommutes(plan, Number(settings.universityCommute) || 0);

  state.materials.forEach((material) => {
    const day = weekDates.findIndex((date) => sameDate(date, parseLocalDate(material.deadline)));
    if (day >= 0) {
      addSlot(plan, day, 8 * 60, 8 * 60 + 25, `Fecha clave: ${material.course}`, "deadline", "Entrega o prueba marcada para que no se pierda en la semana.");
    }
  });

  splitMaterialsIntoTasks(state.materials, settings.maxSession).forEach((task) => {
    const placed = placeTaskBeforeDeadline(plan, task, weekDates, startDay, endDay, settings.breakLength);
    if (!placed && isDateInWeek(parseLocalDate(task.deadline), weekStart)) {
      addSlot(plan, 6, endDay - task.minutes, endDay, task.title, "study", "No encontre un espacio ideal; conviene mover algo con calma.");
    }
  });

  return plan.map((daySlots) => daySlots.sort((a, b) => a.start - b.start));
}

function addTimedItem(plan, day, item, isRoutine) {
  const start = toMinutes(item.start);
  const end = toMinutes(item.end);
  addSlot(plan, day, start, end, item.name, item.type, isRoutine ? "Rutina semanal protegida." : "Actividad puntual de esta semana.");
}

function addUniversityCommutes(plan, commuteMinutes) {
  if (commuteMinutes <= 0) return;
  plan.forEach((slots, day) => {
    const classes = slots.filter((slot) => slot.type === "class").sort((a, b) => a.start - b.start);
    if (!classes.length) return;
    const firstClass = classes[0];
    const lastClass = classes[classes.length - 1];
    addSlot(plan, day, Math.max(0, firstClass.start - commuteMinutes), firstClass.start, "Traslado a la universidad", "commute", "Tiempo reservado para llegar sin apuro a la primera clase.");
    addSlot(plan, day, lastClass.end, lastClass.end + commuteMinutes, "Traslado de vuelta", "commute", "Regreso considerado despues de la ultima clase.");
  });
}

function splitMaterialsIntoTasks(materials, maxSession) {
  return [...materials]
    .sort((a, b) => parseLocalDate(a.deadline) - parseLocalDate(b.deadline))
    .flatMap((material) => {
      const parts = [
        { label: "Resumen", minutes: material.summaryMinutes },
        { label: "Estudio profundo", minutes: material.totalMinutes - material.summaryMinutes - material.reviewMinutes },
        { label: "Repaso activo", minutes: material.reviewMinutes }
      ];
      return parts.flatMap((part) => splitPart(material, part, maxSession));
    });
}

function splitPart(material, part, maxSession) {
  const chunks = [];
  let remaining = Math.max(20, part.minutes);
  let count = 1;
  while (remaining > 0) {
    const minutes = Math.min(maxSession, remaining);
    chunks.push({
      materialId: material.id,
      title: `${part.label}: ${material.course}${remaining > maxSession ? ` ${count}` : ""}`,
      minutes,
      deadline: material.deadline,
      note: friendlyStudyNote(material, part.label)
    });
    remaining -= minutes;
    count += 1;
  }
  return chunks;
}

function placeTaskBeforeDeadline(plan, task, weekDates, startDay, endDay, breakLength) {
  const deadline = parseLocalDate(task.deadline);
  let latestDay = weekDates.findIndex((date) => sameDate(date, deadline));
  if (latestDay < 0 && deadline > weekDates[6]) latestDay = 6;
  if (latestDay < 0) return false;

  for (let day = latestDay; day >= 0; day -= 1) {
    const gaps = findGaps(plan[day], startDay, endDay).reverse();
    for (const gap of gaps) {
      const needed = task.minutes + breakLength;
      if (gap.end - gap.start >= needed) {
        const start = gap.end - needed;
        addSlot(plan, day, start, start + task.minutes, task.title, "study", task.note);
        addSlot(plan, day, start + task.minutes, start + task.minutes + breakLength, "Pausa breve", "break", "Descansar ayuda a que lo estudiado se quede.");
        return true;
      }
    }
  }
  return false;
}

function renderWeekCalendar() {
  const weekDates = getWeekDates(currentWeek);
  els.weekCalendar.innerHTML = dayNames
    .map((day, index) => {
      const slots = currentPlan[index] || [];
      return `
        <section class="day-column">
          <div class="day-title">${day}<small>${formatShortDate(weekDates[index])}</small></div>
          <div class="slot-list">
            ${slots.length ? slots.map(renderSlot).join("") : `<p class="empty-slot">Espacio disponible para respirar, avanzar o reajustar.</p>`}
          </div>
        </section>
      `;
    })
    .join("");
}

function renderMonthCalendar() {
  const gridStart = getWeekStart(currentMonth);
  const cells = Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
  const heads = shortDays.map((day) => `<div class="month-head">${day}</div>`).join("");
  const body = cells.map((date) => renderMonthCell(date, currentMonth.getMonth())).join("");
  els.monthCalendar.innerHTML = heads + body;
  document.querySelectorAll("[data-month-date]").forEach((cell) => {
    cell.addEventListener("click", () => openEventForDate(parseLocalDate(cell.dataset.monthDate)));
  });
}

function renderMonthCell(date, currentMonth) {
  const items = getMonthItems(date).slice(0, 4);
  const muted = date.getMonth() !== currentMonth ? " muted" : "";
  return `
    <button class="month-cell${muted}" data-month-date="${formatInputDate(date)}" type="button" aria-label="Agregar actividad el ${formatDate(date)}">
      <div class="month-date"><span>${date.getDate()}</span></div>
      ${items.map((item) => `<span class="month-dot ${item.kind}">${escapeHtml(item.title)}</span>`).join("")}
    </button>
  `;
}

function getMonthItems(date) {
  const items = [];
  state.events.filter((event) => sameDate(parseLocalDate(event.date), date)).forEach((event) => items.push({ kind: "event", title: event.name }));
  state.materials.filter((material) => sameDate(parseLocalDate(material.deadline), date)).forEach((material) => items.push({ kind: "deadline", title: material.course }));
  return items;
}

function renderLists() {
  els.materialsList.innerHTML = state.materials.length
    ? state.materials.map(renderMaterialCard).join("")
    : `<p class="empty-state">Aun no hay materiales. Agrega uno cuando tengas prueba, entrega o lectura.</p>`;
  els.routineList.innerHTML = state.routines.length
    ? state.routines.map(renderRoutineCard).join("")
    : `<p class="empty-state">Configura clases y actividades que se repiten cada semana.</p>`;
  els.eventList.innerHTML = state.events.length
    ? state.events.map(renderEventCard).join("")
    : `<p class="empty-state">Aqui van actividades de una sola fecha.</p>`;

  bindDeleteButtons("material", "materials");
  bindDeleteButtons("routine", "routines");
  bindDeleteButtons("event", "events");
}

function renderMaterialCard(material) {
  return `
    <article class="item-card">
      <strong>${escapeHtml(material.course)}</strong>
      <div class="meta-row">
        <span class="pill">${material.pages} pag. aprox.</span>
        <span class="pill">${formatDuration(material.totalMinutes)}</span>
        <span class="pill">${difficultyMap[material.difficulty]?.label || "Medio"}</span>
      </div>
      <small>Fecha clave: ${formatDate(parseLocalDate(material.deadline))}</small>
      <button class="quiet-button" data-delete-material="${material.id}" type="button">Quitar</button>
    </article>
  `;
}

function renderRoutineCard(routine) {
  return `
    <article class="item-card">
      <strong>${escapeHtml(routine.name)}</strong>
      <div class="meta-row">
        <span class="pill">${dayNames[routine.day]}</span>
        <span class="pill">${routine.start} a ${routine.end}</span>
        <span class="pill">${typeLabels[routine.type]}</span>
      </div>
      <button class="quiet-button" data-delete-routine="${routine.id}" type="button">Quitar</button>
    </article>
  `;
}

function renderEventCard(event) {
  return `
    <article class="item-card">
      <strong>${escapeHtml(event.name)}</strong>
      <div class="meta-row">
        <span class="pill">${formatDate(parseLocalDate(event.date))}</span>
        <span class="pill">${event.start} a ${event.end}</span>
        <span class="pill">${typeLabels[event.type]}</span>
      </div>
      <button class="quiet-button" data-delete-event="${event.id}" type="button">Quitar</button>
    </article>
  `;
}

function bindDeleteButtons(kind, key) {
  document.querySelectorAll(`[data-delete-${kind}]`).forEach((button) => {
    button.addEventListener("click", () => {
      state[key] = state[key].filter((item) => item.id !== button.dataset[`delete${capitalize(kind)}`]);
      saveAndRender();
    });
  });
}

function renderSummary() {
  const studyMinutes = state.materials.reduce((sum, item) => sum + item.totalMinutes, 0);
  const plannedMinutes = currentPlan.flat().reduce((sum, slot) => sum + slot.end - slot.start, 0);
  const studyShare = plannedMinutes ? studyMinutes / plannedMinutes : 0;
  els.materialCount.textContent = state.materials.length;
  els.studyHours.textContent = formatDuration(studyMinutes);
  els.routineCount.textContent = state.routines.length;
  els.riskLevel.textContent = studyShare > 0.45 ? "Carga alta" : studyShare > 0.28 ? "Atencion" : "Listo";
  els.riskLevel.classList.toggle("danger-text", studyShare > 0.45);
  renderCalendarTitle();
}

function renderCalendarTitle() {
  const weekEnd = addDays(currentWeek, 6);
  els.calendarTitle.textContent = activeView === "week"
    ? `Semana ${formatShortDate(currentWeek)} - ${formatShortDate(weekEnd)}`
    : new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric" }).format(currentMonth);
}

function renderReminders() {
  const reminders = buildReminders();
  els.reminderList.innerHTML = reminders.length
    ? reminders.map((message) => `<div class="reminder">${escapeHtml(message)}</div>`).join("")
    : `<div class="reminder">Cuando agregues rutina y materiales, te sugerire avances tranquilos y realistas.</div>`;
}

function buildReminders() {
  const today = new Date();
  const todayIndex = dayIndexFromDate(today);
  const upcomingToday = currentPlan[todayIndex]?.filter((slot) => slot.start > today.getHours() * 60 + today.getMinutes()).slice(0, 2) || [];
  const dueSoon = state.materials
    .filter((material) => daysUntil(material.deadline) <= 3)
    .sort((a, b) => parseLocalDate(a.deadline) - parseLocalDate(b.deadline))
    .slice(0, 2);
  const messages = upcomingToday.map((slot) => `A las ${fromMinutes(slot.start)} viene ${slot.title}. Puedes empezar suave, con agua y una meta pequena.`);
  dueSoon.forEach((material) => {
    messages.push(`Para ${material.course}, avanzar hoy te deja margen para comprender sin apuro.`);
  });
  return [...new Set(messages)].slice(0, 4);
}

function scheduleBrowserNotifications() {
  clearNotificationTimers();
  if (!state.settings.notificationsEnabled) return;
  const today = new Date();
  const todayIndex = dayIndexFromDate(today);
  currentPlan[todayIndex]
    ?.filter((slot) => slot.start > today.getHours() * 60 + today.getMinutes())
    .slice(0, 6)
    .forEach((slot) => {
      const nowMinutes = today.getHours() * 60 + today.getMinutes();
      const delay = Math.max(0, (slot.start - nowMinutes) * 60 * 1000);
      const timer = window.setTimeout(() => {
        sendNotice("on time!", `${slot.title} empieza pronto. Respira, toma agua y avanza a tu ritmo.`, slot.id);
      }, Math.min(delay, 2147483647));
      notificationTimers.push(timer);
    });
}

async function toggleNotifications() {
  if (state.settings.notificationsEnabled) {
    state.settings.notificationsEnabled = false;
    clearNotificationTimers();
    saveAndRender();
    showAppNotice("Avisos desactivados. Puedes volver a activarlos cuando quieras.");
    return;
  }

  state.settings.notificationsEnabled = true;
  saveAndRender();
  showAppNotice("Avisos activos dentro de on time!. Ahora pedire permiso para usar avisos del sistema.");

  if (!("Notification" in window)) {
    updateNotificationButton();
    showAppNotice("Este navegador no permite avisos del sistema aqui. Los avisos dentro de on time! seguiran funcionando.");
    return;
  }
  if (Notification.permission === "granted") {
    sendSystemNotice("on time!", "Listo. Te avisare con recordatorios tranquilos, sin presion extra.", "activation");
    updateNotificationButton();
    return;
  }
  if (Notification.permission === "default") {
    Notification.requestPermission().then((permission) => {
      if (!state.settings.notificationsEnabled) return;
      if (permission === "granted") {
        sendSystemNotice("on time!", "Listo. Las notificaciones del navegador tambien quedaron activas.", "activation");
      } else {
        showAppNotice("El navegador no permitio avisos del sistema. Puedes permitirlos desde el icono de candado o permisos del sitio.");
      }
      updateNotificationButton();
    });
    return;
  }
  showAppNotice("Los avisos del sistema estan bloqueados para esta pagina. Cambia el permiso del sitio a Permitir y vuelve a presionar el boton.");
  updateNotificationButton();
}

function sendSystemNotice(title, body, tag) {
  new Notification(title, { body, tag });
}

function sendNotice(title, body, tag) {
  if ("Notification" in window && Notification.permission === "granted") {
    sendSystemNotice(title, body, tag);
  }
  showAppNotice(body);
}

function showAppNotice(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  els.toastShelf.appendChild(toast);
  window.setTimeout(() => toast.remove(), 6200);
}

function updateNotificationButton() {
  els.notifyBtn.textContent = state.settings.notificationsEnabled ? "Avisos activos" : "Activar avisos";
  els.notifyBtn.classList.toggle("active", state.settings.notificationsEnabled);
  els.notifyBtn.title = state.settings.notificationsEnabled ? "Desactivar avisos" : "Activar avisos";
  const permission = "Notification" in window ? Notification.permission : "unsupported";
  els.notifyStatus.classList.remove("ready", "blocked");
  if (!state.settings.notificationsEnabled) {
    els.notifyStatus.textContent = "Avisos del sistema sin activar";
    return;
  }
  if (permission === "granted") {
    els.notifyStatus.textContent = "Avisos del sistema permitidos";
    els.notifyStatus.classList.add("ready");
    return;
  }
  if (permission === "denied") {
    els.notifyStatus.textContent = "Sistema bloqueado por el navegador";
    els.notifyStatus.classList.add("blocked");
    return;
  }
  if (permission === "unsupported") {
    els.notifyStatus.textContent = "Sistema no disponible aqui";
    els.notifyStatus.classList.add("blocked");
    return;
  }
  els.notifyStatus.textContent = "Confirma Permitir en el navegador";
}

function clearNotificationTimers() {
  notificationTimers.forEach((timer) => window.clearTimeout(timer));
  notificationTimers = [];
}

function syncSettingsForm() {
  Object.entries(state.settings).forEach(([key, val]) => {
    const input = document.querySelector(`#${key}`);
    if (!input) return;
    if (input.type === "checkbox") input.checked = Boolean(val);
    else input.value = val;
  });
}

function readSettingsForm() {
  return {
    dayStart: value("#dayStart"),
    dayEnd: value("#dayEnd"),
    maxSession: Number(value("#maxSession")),
    breakLength: Number(value("#breakLength")),
    universityCommute: Number(value("#universityCommute")),
    gentleMode: document.querySelector("#gentleMode").checked
  };
}

function primeDateFields() {
  const today = formatInputDate(new Date());
  if (!value("#deadline")) document.querySelector("#deadline").value = today;
  if (!value("#eventDate")) document.querySelector("#eventDate").value = today;
}

function setDefaultsAfterMaterial() {
  document.querySelector("#studyPace").value = 20;
  document.querySelector("#difficulty").value = "medium";
  document.querySelector("#priority").value = "normal";
  primeDateFields();
}

function setDefaultsAfterRoutine() {
  document.querySelector("#routineStart").value = "09:00";
  document.querySelector("#routineEnd").value = "10:30";
}

function setDefaultsAfterEvent() {
  document.querySelector("#eventStart").value = "16:00";
  document.querySelector("#eventEnd").value = "17:00";
  primeDateFields();
}

function addSlot(plan, day, start, end, title, type, note) {
  if (day < 0 || day > 6 || end <= start) return;
  plan[day].push({ id: crypto.randomUUID(), start, end, title, type, note });
}

function findGaps(slots, startDay, endDay) {
  const sorted = [...slots].sort((a, b) => a.start - b.start);
  const gaps = [];
  let cursor = startDay;
  sorted.forEach((slot) => {
    if (slot.start > cursor) gaps.push({ start: cursor, end: slot.start });
    cursor = Math.max(cursor, slot.end);
  });
  if (cursor < endDay) gaps.push({ start: cursor, end: endDay });
  return gaps.filter((gap) => gap.end - gap.start >= 20);
}

function renderSlot(slot) {
  return `
    <article class="slot ${slot.type}" title="${escapeHtml(slot.note)}">
      <small>${fromMinutes(slot.start)} - ${fromMinutes(slot.end)}</small>
      <strong>${escapeHtml(slot.title)}</strong>
    </article>
  `;
}

function readFileAsText(file) {
  if (!file || file.type === "application/pdf" || file.name.match(/\.(doc|docx)$/i)) return Promise.resolve("");
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => resolve("");
    reader.readAsText(file);
  });
}

function countWords(text) {
  return (text.match(/\b[\p{L}\p{N}]+\b/gu) || []).length;
}

function estimatePagesFromFile(file, typedText) {
  const pageMention = typedText.match(/(\d+)\s*(paginas|pages|hojas)/i);
  if (pageMention) return Number(pageMention[1]);
  if (!file) return Math.max(1, Math.ceil(countWords(typedText) / 500));
  return Math.max(2, Math.ceil(file.size / 4200));
}

function friendlyStudyNote(material, stage) {
  if (stage === "Resumen") return `Primero baja lo importante de ${material.course}; no tiene que quedar perfecto.`;
  if (stage === "Repaso activo") return `Revisa con preguntas cortas para fijar ${material.course}.`;
  return `Avanzar hoy ayuda a entender ${material.course} sin concentrar todo al final.`;
}

function isValidTimeRange(start, end) {
  return toMinutes(end) > toMinutes(start);
}

function value(selector) {
  return document.querySelector(selector).value.trim();
}

function closeDialog(id) {
  document.querySelector(`#${id}`).close();
}

function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function fromMinutes(total) {
  const safe = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function formatDuration(minutes) {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

function getWeekStart(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - dayIndexFromDate(copy));
  return copy;
}

function getWeekDates(weekStart) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

function addDays(date, amount) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + amount);
  return copy;
}

function dayIndexFromDate(date) {
  return (date.getDay() + 6) % 7;
}

function parseLocalDate(value) {
  const [year, month, day] = String(value).split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function sameDate(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function isDateInWeek(date, weekStart) {
  const end = addDays(weekStart, 6);
  return date >= weekStart && date <= end;
}

function daysUntil(valueDate) {
  const target = parseLocalDate(valueDate);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Math.ceil((target - today) / 86400000);
}

function formatInputDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "short" }).format(date);
}

function formatShortDate(date) {
  return new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "short" }).format(date);
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function escapeHtml(valueText) {
  return String(valueText)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

primeDateFields();
saveAndRender();
