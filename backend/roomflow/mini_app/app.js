const tg = window.Telegram && window.Telegram.WebApp;
const desktopPlatform = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
document.body.classList.toggle("desktop-platform", desktopPlatform);
if (tg) {
  tg.ready();
  tg.expand();
  if (tg.setHeaderColor) tg.setHeaderColor("#f5f7fb");
  if (tg.setBackgroundColor) tg.setBackgroundColor("#f5f7fb");
}

let token = sessionStorage.getItem("roomflow_token") || "";
let me = null;
let currentTheme = localStorage.getItem("roomflow_theme") || "light";
document.documentElement.dataset.theme = currentTheme;
let rooms = [];
let users = [];
const days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const $ = selector => document.querySelector(selector);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = "Bearer " + token;
  } else if (tg && tg.initData) {
    headers["X-Telegram-Init-Data"] = tg.initData;
  } else {
    headers["X-Dev-User-Id"] = "1";
  }

  const response = await fetch("/api" + path, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) }
  });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) {
    const error = new Error(data.detail || "Не удалось выполнить запрос");
    error.status = response.status;
    throw error;
  }
  return data;
}

function showMessage(message, type = "error") {
  const element = $("#message");
  element.textContent = message;
  element.classList.remove("hidden", "success");
  if (type === "success") element.classList.add("success");
}
function clearMessage() {
  $("#message").textContent = "";
  $("#message").classList.add("hidden");
}
async function run(callback) {
  clearMessage();
  try { await callback(); }
  catch (error) { showMessage(error.message || "Произошла ошибка"); }
}
function values(form) {
  return Object.fromEntries(new FormData(form).entries());
}
function empty(message, symbol = "◇") {
  return '<div class="empty-state"><span class="empty-icon">' + symbol + "</span>" + escapeHTML(message) + "</div>";
}
function statCard(label, value, icon, tone, note) {
  return '<article class="stat-card"><div class="stat-top"><span>' + label +
    '</span><span class="stat-icon ' + tone + '">' + icon +
    '</span></div><b class="stat-value">' + escapeHTML(value) +
    '</b><small class="stat-note">' + note + "</small></article>";
}

function openEditor(title, fields, save) {
  const dialog = $("#edit-dialog");
  const titleElement = $("#edit-dialog-title");
  const fieldsElement = $("#edit-dialog-fields");
  if (!dialog || !titleElement || !fieldsElement) {
    showMessage("Не удалось открыть форму: элементы окна редактирования не найдены.");
    return;
  }
  titleElement.textContent = title;
  fieldsElement.innerHTML = fields.map(field => {
    const label = '<label>' + escapeHTML(field.label);
    if (field.options) {
      return label + '<select name="' + escapeHTML(field.name) + '">' +
        field.options.map(option => '<option value="' + escapeHTML(option.value) + '"' +
          (String(option.value) === String(field.value) ? " selected" : "") + ">" +
          escapeHTML(option.label) + "</option>").join("") + "</select></label>";
    }
    return label + '<input name="' + escapeHTML(field.name) + '" type="' +
      escapeHTML(field.type || "text") + '" value="' + escapeHTML(field.value || "") +
      '" ' + (field.required === false ? "" : "required") + '></label>';
  }).join("");
  dialog.showModal();
  $("#edit-dialog-form").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const data = values(event.currentTarget);
      await save(data);
      dialog.close();
      showMessage("Изменения сохранены.", "success");
    });
  };
}
function closeEditor() {
  $("#edit-dialog").close();
}
$("#edit-dialog-close").addEventListener("click", closeEditor);
$("#edit-dialog-cancel").addEventListener("click", closeEditor);
$("#edit-dialog").addEventListener("click", event => {
  if (event.target === $("#edit-dialog")) closeEditor();
});


function applyTheme(theme) {
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("roomflow_theme", theme);
  const button = $("#theme-toggle");
  if (button) {
    button.textContent = theme === "dark" ? "☀" : "◐";
    button.title = theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему";
    button.setAttribute("aria-label", button.title);
  }
}
$("#theme-toggle").addEventListener("click", () => applyTheme(currentTheme === "dark" ? "light" : "dark"));
applyTheme(currentTheme);

function showLogin(message = "") {
  $("#app").classList.add("hidden");
  $("#login-screen").classList.remove("hidden");
  $("#login-error").textContent = message;
  $("#login-error").classList.toggle("hidden", !message);
}
function showApp() {
  $("#login-screen").classList.add("hidden");
  $("#app").classList.remove("hidden");
  const isAdmin = me.role === "admin";
  document.body.classList.toggle("is-admin", isAdmin);
  document.querySelectorAll(".admin-only").forEach(element => {
    element.classList.toggle("hidden", !isAdmin);
  });
  $("#user-name").textContent = me.name || me.username || "Пользователь";
  $("#user-role").textContent = isAdmin ? "Администратор" : "Пользователь";
  $("#user-avatar").textContent = (me.name || me.username || "R").trim().charAt(0).toUpperCase();
  $("#welcome-title").textContent = "Здравствуйте, " + (me.name || "коллега") + "!";
  $("#welcome-subtitle").textContent = isAdmin
    ? "Управляйте кабинетами, ключами и работой команды из одного места."
    : "Здесь собраны кабинеты, ключи и расписание для вашей работы.";
  $("#today-label").textContent = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long", day: "numeric", month: "long"
  }).format(new Date());
}

function page(name) {
  document.querySelectorAll(".page").forEach(element => {
    element.classList.toggle("hidden", element.id !== name);
  });
  document.querySelectorAll(".nav-button[data-page]").forEach(element => {
    element.classList.toggle("active", element.dataset.page === name);
  });
  const active = document.querySelector('.nav-button[data-page="' + name + '"]');
  $("#current-section").textContent = active ? active.textContent.trim() : "Обзор";
  run(() => load(name));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-button[data-page]").forEach(button => {
  button.addEventListener("click", () => page(button.dataset.page));
});
document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => page(button.dataset.go));
});
$("[data-home]").addEventListener("click", event => {
  event.preventDefault();
  page("home");
});

function fillRooms() {
  ["#key-form select"].forEach(selector => {
    const element = $(selector);
    if (!element) return;
    const first = element.options[0].outerHTML;
    element.innerHTML = first + rooms.map(room =>
      '<option value="' + room.id + '">' + escapeHTML(room.name) + "</option>"
    ).join("");
  });
}

async function prepareLookups() {
  rooms = await api("/rooms");
  fillRooms();

}

async function load(name) {
  if (name === "home") {
    const data = await api("/dashboard");
    $("#stats").innerHTML =
      statCard("Кабинеты", data.rooms, '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>', "lilac", "Активные помещения") +
      statCard("Ключи", data.keys, '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 8-8L22 6l-2 2 2 2-3 3-2-2-2 2"/></svg>', "mint", "В системе") +
      statCard("Свободно", data.free_keys, '<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>', "blue", "Можно выдать") +
      statCard("Сотрудники", data.teachers, '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/></svg>', "rose", "В команде");
  }

  if (name === "rooms") {
    rooms = await api("/rooms");
    fillRooms();
    $("#room-list").innerHTML = rooms.map(room =>
      '<article class="room-card"><h3>' + escapeHTML(room.name) +
      '</h3><div class="room-meta"><span class="pill">' + escapeHTML(room.floor || "Этаж не указан") +
      '</span><span class="pill">Ключей: ' + escapeHTML(room.keys_count) +
      "</span></div>" + (room.description ? '<small class="item-sub">' + escapeHTML(room.description) + "</small>" : "") +
      (me.role === "admin" ? '<div class="item-actions room-actions"><button class="action-button neutral" data-edit-room="' + room.id + '">Изменить</button><button class="action-button danger" data-delete-room="' + room.id + '">В архив</button></div>' : "") +
      "</article>"
    ).join("") || empty("Кабинетов пока нет.", "▦");
    document.querySelectorAll("[data-edit-room]").forEach(button => {
      button.onclick = () => run(async () => {
        const room = rooms.find(item => item.id === Number(button.dataset.editRoom));
        openEditor("Изменить кабинет", [
          { name: "name", label: "Название кабинета", value: room.name },
          { name: "floor", label: "Этаж", value: room.floor || "", required: false },
          { name: "description", label: "Описание", value: room.description || "", required: false }
        ], async data => {
          await api("/rooms/" + room.id, { method: "PATCH", body: JSON.stringify(data) });
          await load("rooms");
        });
      });
    });
    document.querySelectorAll("[data-delete-room]").forEach(button => {
      button.onclick = () => run(async () => {
        if (!confirm("Убрать кабинет из активного списка? Его ключи и история сохранятся. Выданные ключи сначала нужно вернуть.")) return;
        await api("/rooms/" + button.dataset.deleteRoom, { method: "DELETE" });
        await load("rooms");
        await prepareLookups();
        showMessage("Кабинет убран из списка. История сохранена.", "success");
      });
    });
  }

  if (name === "keys") {
    const data = await api("/keys");
    const colleagues = await api("/colleagues");
    const incoming = me.role === "admin" ? [] : await api("/key-transfers/incoming");
    const outgoing = me.role === "admin" ? [] : await api("/key-transfers/outgoing");
    $("#key-total").textContent = data.length + " ключей";

    const incomingPanel = $("#incoming-transfers");
    const incomingList = $("#incoming-transfer-list");
    if (incomingPanel && incomingList) incomingPanel.classList.toggle("hidden", !incoming.length);
    if (incomingList) incomingList.innerHTML = incoming.map(item =>
      '<article class="request-card"><div class="request-person"><span class="request-avatar">↙</span><div><b>' +
      escapeHTML(item.sender_name) + '</b><small>Передаёт ' + escapeHTML(item.key_name) + ' · ' +
      escapeHTML(item.room_name) + '</small></div></div><button class="action-button" data-confirm-transfer="' +
      item.id + '">Подтвердить получение</button></article>'
    ).join("");
    const outgoingPanel = $("#outgoing-transfers");
    const outgoingList = $("#outgoing-transfer-list");
    if (outgoingPanel && outgoingList) outgoingPanel.classList.toggle("hidden", !outgoing.length);
    if (outgoingList) outgoingList.innerHTML = outgoing.map(item =>
      '<article class="request-card"><div class="request-person"><span class="request-avatar">…</span><div><b>' +
      escapeHTML(item.key_name) + '</b><small>Ожидает подтверждения от ' + escapeHTML(item.recipient_name) +
      '</small></div></div><span class="status pending">Ожидает</span></article>'
    ).join("");

    const keyList = $("#key-list");
    if (keyList) keyList.innerHTML = data.map(key => {
      const own = key.holder_id === me.id;
      const held = Boolean(key.holder_id);
      return '<article class="key-card ' + (held ? "key-held" : "key-free") + '">' +
        '<div class="key-card-icon"><svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 8-8L22 6l-2 2 2 2-3 3-2-2-2 2"/></svg></div><div class="key-card-main">' +
        '<div class="key-card-title"><h3>' + escapeHTML(key.name) + '</h3><span class="status ' +
        (held ? "busy" : "") + '">' + (held ? (own ? "У вас" : "Выдан") : "Свободен") +
        '</span></div><div class="key-card-meta"><span>' + escapeHTML(key.room_name) + '</span>' +
        (held ? '<span class="holder-label">Сейчас у: <b>' + escapeHTML(key.holder_name || "—") + '</b></span>' : "") +
        '</div></div><div class="item-actions">' +
        (own ? '<button class="action-button" data-transfer-key="' + key.id + '">Передать сотруднику</button>' : "") +
        (me.role === "admin" && !held ? '<button class="action-button" data-assign-key="' + key.id + '">Выдать сотруднику</button>' : "") +
        (me.role === "admin" ? '<button class="action-button neutral" data-edit-key="' + key.id + '">Изменить</button><button class="action-button danger" data-delete-key="' + key.id + '">В архив</button>' : "") +
        '</div></article>';
    }).join("") || empty("Ключей пока нет. Администратор может добавить первый ключ.", "⌑");

    document.querySelectorAll("[data-confirm-transfer]").forEach(button => {
      button.onclick = () => run(async () => {
        await api("/key-transfers/" + button.dataset.confirmTransfer + "/confirm", {method:"POST"});
        await load("keys");
        showMessage("Получение ключа подтверждено. Теперь он закреплён за вами.", "success");
      });
    });
    document.querySelectorAll("[data-assign-key]").forEach(button => {
      button.onclick = () => {
        const key = data.find(item => item.id === Number(button.dataset.assignKey));
        openEditor("Выдать " + key.name, [
          {name:"user_id",label:"Сотрудник",value:"",options:colleagues.map(person=>({value:person.id,label:person.name}))}
        ], async formData => {
          await api("/keys/" + key.id + "/assign", {method:"POST",body:JSON.stringify({user_id:Number(formData.user_id)})});
          await load("keys");
          showMessage("Ключ выдан сотруднику.", "success");
        });
      };
    });
    document.querySelectorAll("[data-transfer-key]").forEach(button => {
      button.onclick = () => {
        const key = data.find(item => item.id === Number(button.dataset.transferKey));
        openEditor("Передать " + key.name, [
          {name:"user_id",label:"Кому передать ключ",value:"",options:colleagues.filter(person=>person.id!==me.id).map(person=>({value:person.id,label:person.name}))}
        ], async formData => {
          await api("/keys/" + key.id + "/transfer", {method:"POST",body:JSON.stringify({user_id:Number(formData.user_id)})});
          await load("keys");
          showMessage("Запрос передачи отправлен. Вы останетесь ответственным до подтверждения получателя.", "success");
        });
      };
    });
    document.querySelectorAll("[data-edit-key]").forEach(button => {
      button.onclick = () => run(async () => {
        const key = data.find(item => item.id === Number(button.dataset.editKey));
        openEditor("Изменить ключ", [
          { name: "name", label: "Название ключа", value: key.name },
          { name: "room_id", label: "Кабинет", value: key.room_id, options: rooms.map(room => ({ value: room.id, label: room.name })) }
        ], async formData => {
          await api("/keys/" + key.id, {method:"PATCH",body:JSON.stringify({name:formData.name.trim(),room_id:Number(formData.room_id)})});
          await load("keys");
        });
      });
    });
    document.querySelectorAll("[data-delete-key]").forEach(button => {
      button.onclick = () => run(async () => {
        if (!confirm("Убрать свободный ключ из активного списка? История сохранится.")) return;
        await api("/keys/" + button.dataset.deleteKey, {method:"DELETE"});
        await load("keys");
        showMessage("Ключ убран из активного списка.", "success");
      });
    });
  }

 {
    const data = await api("/issues");
    const labels = { new: "Новая", in_progress: "В работе", done: "Решена" };
    $("#issue-list").innerHTML = data.map(issue =>
      '<article class="list-item"><div class="item-main"><h3 class="item-title">' +
      escapeHTML(issue.title) + '</h3><small class="item-sub">' +
      escapeHTML(issue.room_name) + " · " + escapeHTML(issue.user_name) +
      "</small>" + (issue.description ? '<small class="item-sub">' + escapeHTML(issue.description) + "</small>" : "") +
      '<span class="status ' + (issue.status === "done" ? "done" : "busy") + '">' +
      escapeHTML(labels[issue.status] || issue.status) + "</span></div>" +
      (me.role === "admin" && issue.status !== "done"
        ? '<div class="item-actions">' +
          (issue.status === "new" ? '<button class="action-button" data-progress="' + issue.id + '">В работу</button>' : "") +
          '<button class="action-button" data-done="' + issue.id + '">Решена</button></div>' : "") +
      "</article>"
    ).join("") || empty("Заявок пока нет.", "⚑");

    document.querySelectorAll("[data-progress]").forEach(button => {
      button.onclick = () => updateIssue(button.dataset.progress, "in_progress");
    });
    document.querySelectorAll("[data-done]").forEach(button => {
      button.onclick = () => updateIssue(button.dataset.done, "done");
    });
  }

  if (name === "history") {
    const data = await api("/history");
    $("#history-list").innerHTML = data.map(event =>
      '<article class="list-item"><div class="item-main"><h3 class="item-title">' +
      (event.action === "checkout" ? "Ключ выдан: " : event.action === "transfer" ? "Ключ передан: " : "Ключ возвращён: ") +
      escapeHTML(event.key_name) + '</h3><small class="item-sub">' +
      escapeHTML(event.room_name) + " · " + escapeHTML(event.user_name) +
      '</small><small class="item-sub">' + escapeHTML(event.created_at) +
      "</small></div><span class=\"status " + (event.action === "checkout" ? "busy" : event.action === "transfer" ? "pending" : "") + "\">" +
      (event.action === "checkout" ? "Выдача" : event.action === "transfer" ? "Передача" : "Возврат") + "</span></article>"
    ).join("") || empty("Операций пока нет.", "↺");
  }

  if (name === "users" && me.role === "admin") {
    users = await api("/users");
    const userTotal = $("#user-total");
    const userList = $("#user-list");
    if (userTotal) userTotal.textContent = users.length + " записей";
    if (userList) userList.innerHTML = users.map(user =>
      '<article class="list-item"><div class="item-main"><h3 class="item-title">' +
      escapeHTML(user.name) + '</h3><small class="item-sub">' +
      (user.username ? "Логин: " + escapeHTML(user.username) : "Вход через Telegram") +
      " · " + (user.role === "admin" ? "Администратор" : "Пользователь") +
      '</small><span class="status ' + (user.active ? "" : "off") + '">' +
      (user.active ? "Доступ активен" : "Доступ отключён") +
      "</span></div><div class=\"item-actions\">" +
      (user.username ? '<button class="action-button neutral" data-reset="' + user.id + '">Пароль</button>' : "") +
      (user.id !== me.id ? '<button class="action-button ' + (user.active ? "danger" : "") +
        '" data-toggle-user="' + user.id + '" data-active="' + user.active + '">' +
        (user.active ? "Отключить" : "Включить") + "</button>" : "") +
      "</div></article>"
    ).join("") || empty("Пользователей пока нет.", "♙");

    document.querySelectorAll("[data-toggle-user]").forEach(button => {
      button.onclick = () => run(async () => {
        const active = button.dataset.active !== "1";
        await api("/users/" + button.dataset.toggleUser, {
          method: "PATCH", body: JSON.stringify({ active })
        });
        await load("users");
        showMessage(active ? "Доступ восстановлен." : "Доступ отключён.", "success");
      });
    });
    document.querySelectorAll("[data-reset]").forEach(button => {
      button.onclick = () => run(async () => {
        const target = users.find(item => item.id === Number(button.dataset.reset));
        openEditor("Сбросить пароль: " + target.name, [
          { name: "password", label: "Новый пароль (не менее 8 символов)", type: "password" }
        ], async formData => {
          if (formData.password.length < 8) throw new Error("Пароль должен содержать не менее 8 символов");
          await api("/users/" + target.id, {
            method: "PATCH", body: JSON.stringify({ password: formData.password })
          });
          showMessage("Пароль обновлён. Передайте новый пароль сотруднику.", "success");
        });
      });
    });
  }
}

async function refreshUsers() {
  users = await api("/users");
  const select = null;
  if (select) {
    select.innerHTML = '<option value="">Выберите пользователя</option>' +
      users.filter(user => user.role === "teacher" && user.active).map(user =>
        '<option value="' + user.id + '">' + escapeHTML(user.name) + "</option>"
      ).join("");
  }
}

function submit(formSelector, endpoint, convert, after) {
  const form = $(formSelector);
  if (!form) {
    console.warn("RoomFlow: форма не найдена:", formSelector);
    return;
  }
  form.onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const data = values(form);
      if (convert) convert(data);
      const button = form.querySelector('button[type="submit"]');
      const original = button.innerHTML;
      button.disabled = true;
      button.textContent = "Сохраняем…";
      try {
        await api(endpoint, { method: "POST", body: JSON.stringify(data) });
        form.reset();
        if (form.closest("details")) form.closest("details").open = false;
        if (after) await after();
        const target = {
          "#room-form": "rooms", "#key-form": "keys",
          "#schedule-form": "schedule", "#issue-form": "issues",
          "#user-form": "users"
        }[formSelector];
        await load(target);
        showMessage("Изменения сохранены.", "success");
      } finally {
        button.disabled = false;
        button.innerHTML = original;
      }
    });
  };
}

submit("#room-form", "/rooms");
submit("#key-form", "/keys", data => data.room_id = Number(data.room_id));
submit("#user-form", "/users", data => {
  data.username = data.username.trim().toLowerCase();
}, refreshUsers);

async function startApp() {
  try {
    me = await api("/me");
    showApp();
    await prepareLookups();
    await load("home");
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      token = "";
      sessionStorage.removeItem("roomflow_token");
      showLogin();
    } else {
      showLogin(error.message || "Не удалось подключиться к RoomFlow");
    }
  }
}

$("#login-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  const errorElement = $("#login-error");
  errorElement.classList.add("hidden");
  button.disabled = true;
  button.textContent = "Проверяем данные…";
  try {
    const data = values(form);
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: data.username.trim().toLowerCase(),
        password: data.password
      })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || "Не удалось войти");
    token = result.token;
    sessionStorage.setItem("roomflow_token", token);
    me = result.user;
    form.reset();
    showApp();
    await prepareLookups();
    await load("home");
  } catch (error) {
    errorElement.textContent = error.message || "Проверьте логин и пароль";
    errorElement.classList.remove("hidden");
  } finally {
    button.disabled = false;
    button.innerHTML = '<span>Войти в RoomFlow</span><span aria-hidden="true">→</span>';
  }
});

$("#logout-button").addEventListener("click", async () => {
  if (token) {
    try { await api("/logout", { method: "POST" }); } catch {}
  }
  token = "";
  sessionStorage.removeItem("roomflow_token");
  me = null;
  showLogin();
});

function updateFullscreenButton() {
  const button = $("#expand-button");
  const active = Boolean((tg && tg.isFullscreen) || document.fullscreenElement);
  button.title = active ? "Вернуться к обычному окну" : "Открыть на весь экран";
  button.setAttribute("aria-label", button.title);
  button.setAttribute("aria-pressed", String(active));
  button.classList.toggle("is-fullscreen", active);
}

$("#expand-button").addEventListener("click", async () => {
  const button = $("#expand-button");
  button.disabled = true;
  try {
    if (tg && typeof tg.requestFullscreen === "function" && typeof tg.exitFullscreen === "function") {
      if (tg.isFullscreen) tg.exitFullscreen();
      else tg.requestFullscreen();
    } else if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    } else {
      showMessage("Полноэкранный режим не поддерживается этим браузером.");
    }
  } catch (error) {
    showMessage("Не удалось переключить режим экрана: " + (error.message || "операция отклонена"));
  } finally {
    button.disabled = false;
    updateFullscreenButton();
  }
});

if (tg && typeof tg.onEvent === "function") {
  tg.onEvent("fullscreenChanged", updateFullscreenButton);
  tg.onEvent("fullscreenFailed", () => showMessage("Telegram не разрешил полноэкранный режим."));
}
document.addEventListener("fullscreenchange", updateFullscreenButton);
updateFullscreenButton();

startApp();

setInterval(() => {

}, 60000);
