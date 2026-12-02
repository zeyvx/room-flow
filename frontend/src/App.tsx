import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

type Person = { id: number; name: string; role: string; telegram_id?: number };
type Room = { id: number; name: string; floor: string; description: string; keys_count: number };
type KeyItem = { id: number; name: string; code: string; room_id: number; room_name: string; available: boolean; holder: string | null };
type Issue = { id: number; title: string; description: string; photo: string | null; status: string; room: string; room_id: number; author: string; created_at: string };
type Event = { id: number; action: string; key: string; room: string; user: string; note: string; created_at: string };
type Lesson = { id: number; room: string; room_id: number; teacher: string; teacher_id: number; subject: string; group_name: string; weekday: number; start_time: string; end_time: string };
type Stats = { rooms: number; keys: number; busy_keys: number; new_issues: number };

const apiUrl = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const webApp = window.Telegram?.WebApp;
const days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];

async function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (webApp?.initData) headers.set("X-Telegram-Init-Data", webApp.initData);
  if (!webApp?.initData && import.meta.env.DEV && import.meta.env.VITE_DEV_USER_ID) {
    headers.set("X-Dev-User-Id", import.meta.env.VITE_DEV_USER_ID);
  }
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(`${apiUrl}/api${path}`, { ...init, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "Не удалось выполнить запрос");
  return data;
}

function App() {
  const [user, setUser] = useState<Person | null>(null);
  const [stats, setStats] = useState<Stats>({ rooms: 0, keys: 0, busy_keys: 0, new_issues: 0 });
  const [rooms, setRooms] = useState<Room[]>([]);
  const [keys, setKeys] = useState<KeyItem[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [users, setUsers] = useState<Person[]>([]);
  const [tab, setTab] = useState("home");
  const [qrItem, setQrItem] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setError("");
      const [me, dashboard, roomList, keyList, issueList, history, schedule] = await Promise.all([
        api("/me"), api("/dashboard"), api("/rooms"), api("/keys"),
        api("/issues"), api("/history"), api("/schedule"),
      ]);
      setUser(me); setStats(dashboard); setRooms(roomList); setKeys(keyList);
      setIssues(issueList); setEvents(history); setLessons(schedule);
      if (me.role === "admin") setUsers(await api("/users"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    webApp?.ready();
    webApp?.expand();
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    try { setError(""); await action(); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Ошибка"); }
  }

  async function submit(event: FormEvent<HTMLFormElement>, path: string, convert: (form: FormData) => unknown, multipart = false) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await run(() => api(path, { method: "POST", body: multipart ? data : JSON.stringify(convert(data)) }));
    form.reset();
  }

  const nav: [string, string, string][] = [
    ["home", "Обзор", "⌂"], ["rooms", "Кабинеты", "▦"], ["keys", "Ключи", "⚿"],
    ["issues", "Неисправности", "⚠"], ["schedule", "Расписание", "▤"],
    ["history", "История", "↻"],
  ];
  if (user?.role === "admin") nav.push(["users", "Сотрудники", "♙"]);

  if (loading) return <div className="center-screen"><div className="loader" />Загружаем RoomFlow…</div>;
  if (!user) return <div className="center-screen"><div className="login-card"><div className="logo">R</div><h1>RoomFlow</h1><p>{error || "Не удалось войти в систему."}</p><button className="primary" onClick={() => void load()}>Повторить</button><small>Откройте приложение через Telegram. Если вы администратор, проверьте ADMIN_TELEGRAM_IDS.</small></div></div>;

  const roomForm = (event: FormEvent<HTMLFormElement>) => submit(event, "/rooms", (form) => ({
    name: form.get("name"), floor: form.get("floor"), description: form.get("description"),
  }));
  const keyForm = (event: FormEvent<HTMLFormElement>) => submit(event, "/keys", (form) => ({
    name: form.get("name"), code: form.get("code"), room_id: Number(form.get("room_id")),
  }));
  const issueForm = (event: FormEvent<HTMLFormElement>) => submit(event, "/issues", () => ({}), true);
  const userForm = (event: FormEvent<HTMLFormElement>) => submit(event, "/users", (form) => ({
    name: form.get("name"), telegram_id: Number(form.get("telegram_id")), role: form.get("role"),
  }));
  const scheduleForm = (event: FormEvent<HTMLFormElement>) => submit(event, "/schedule", (form) => ({
    subject: form.get("subject"), group_name: form.get("group_name"),
    room_id: Number(form.get("room_id")), teacher_id: Number(form.get("teacher_id")),
    weekday: Number(form.get("weekday")), start_time: form.get("start_time"), end_time: form.get("end_time"),
  }));

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon">R</span><span>RoomFlow</span></div>
      <div className="side-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      <nav>{nav.map(([id, label, icon]) => <button key={id} className={tab === id ? "nav-item active" : "nav-item"} onClick={() => setTab(id)}>
        <span className="nav-icon">{icon}</span>{label}
        {id === "issues" && stats.new_issues > 0 && <b className="nav-count">{stats.new_issues}</b>}
      </button>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div>
        <div className="user-meta"><strong>{user.name}</strong><span>{user.role === "admin" ? "Администратор" : "Преподаватель"}</span></div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar"><div><span className="top-label">ROOMFLOW / {user.institution || "УЧРЕЖДЕНИЕ"}</span>
        <h1>{nav.find((item) => item[0] === tab)?.[1]}</h1></div>
        <button className="icon-button" onClick={() => void load()} title="Обновить">↻</button>
      </header>
      {error && <div className="alert">{error}<button onClick={() => setError("")}>×</button></div>}

      {tab === "home" && <>
        <section className="welcome-panel"><div><span className="welcome-tag">ПАНЕЛЬ УПРАВЛЕНИЯ</span>
          <h2>Порядок в каждом<br />учебном пространстве.</h2><p>Кабинеты, ключи и заявки — в одном месте.</p></div>
          <div className="welcome-art"><div className="art-card art-one">ROOM <b>204</b></div><div className="art-card art-two">KEY <b>№ 08</b></div><div className="art-orbit" /></div>
        </section>
        <section className="stats-grid">
          <Stat label="Кабинеты" value={stats.rooms} icon="▦" />
          <Stat label="Всего ключей" value={stats.keys} icon="⚿" />
          <Stat label="На руках" value={stats.busy_keys} icon="↗" />
          <Stat label="Новые заявки" value={stats.new_issues} icon="⚠" />
        </section>
        <div className="section-heading"><div><span className="muted-label">БЫСТРЫЙ ДОСТУП</span><h2>Частые действия</h2></div></div>
        <div className="quick-grid">
          <button onClick={() => setTab("keys")}><span>⚿</span><b>Получить ключ</b><small>Посмотреть свободные ключи</small></button>
          <button onClick={() => setTab("issues")}><span>＋</span><b>Сообщить о проблеме</b><small>Создать заявку с фотографией</small></button>
          <button onClick={() => setTab("rooms")}><span>▦</span><b>Найти кабинет</b><small>Список учебных помещений</small></button>
        </div>
      </>}

      {tab === "rooms" && <>
        {user.role === "admin" && <form className="form-card inline-form" onSubmit={roomForm}>
          <div className="form-title">Добавить кабинет</div><input name="name" placeholder="Название, например 204" required />
          <input name="floor" placeholder="Этаж" /><input name="description" placeholder="Описание" />
          <button className="primary">Добавить</button>
        </form>}
        <div className="room-grid">{rooms.map((room) => <article className="room-card" key={room.id}>
          <div className="room-symbol">▦</div><span className="room-floor">{room.floor ? `ЭТАЖ ${room.floor}` : "КАБИНЕТ"}</span>
          <h3>{room.name}</h3><p>{room.description || "Учебное помещение"}</p>
          <div className="room-bottom"><span>{room.keys_count} ключей</span><button onClick={() => setQrItem(qrItem === `room-${room.id}` ? "" : `room-${room.id}`)}>QR-код</button><button onClick={() => setTab("keys")}>Ключи →</button></div>{qrItem === `room-${room.id}` && <div className="qr-view"><QRCodeSVG value={`room:${room.id}`} size={112} /><small>Кабинет {room.name}</small></div>}
        </article>)}</div>
        {!rooms.length && <Empty text="Кабинетов пока нет." />}
      </>}

      {tab === "keys" && <>
        {user.role === "admin" && <form className="form-card inline-form" onSubmit={keyForm}>
          <div className="form-title">Добавить ключ</div><input name="name" placeholder="Название ключа" required />
          <input name="code" placeholder="Уникальный код / QR" required />
          <select name="room_id" required defaultValue=""><option value="" disabled>Кабинет</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select>
          <button className="primary">Добавить</button>
        </form>}
        <div className="list-card">{keys.map((key) => <div className="key-wrap" key={key.id}><div className="key-row">
          <div className="key-symbol">⚿</div><div className="row-main"><b>{key.name}</b><span>{key.room_name} · {key.code}</span>{key.holder && <small>У {key.holder}</small>}</div>
          <button className="qr-button" onClick={() => setQrItem(qrItem === `key-${key.id}` ? "" : `key-${key.id}`)}>QR</button>
          <span className={key.available ? "pill available" : "pill busy"}>{key.available ? "Свободен" : "На руках"}</span>
          {key.available ? <button className="small-primary" onClick={() => void run(() => api(`/keys/${key.id}/checkout`, { method: "POST", body: JSON.stringify({ note: "" }) }))}>Получить</button>
            : (key.holder === user.name || user.role === "admin") ? <button className="small-button" onClick={() => void run(() => api(`/keys/${key.id}/return`, { method: "POST", body: JSON.stringify({ note: "" }) }))}>Вернуть</button>
            : <span className="muted-text">Недоступен</span>}
        </div>{qrItem === `key-${key.id}` && <div className="qr-view key-qr"><QRCodeSVG value={`key:${key.code}`} size={100} /><small>{key.code}</small></div>}</div>)}
        {!keys.length && <Empty text="Ключи ещё не добавлены." />}
      </>}

      {tab === "issues" && <>
        <form className="form-card issue-form" onSubmit={issueForm}>
          <div className="form-title">Сообщить о неисправности</div>
          <select name="room_id" required defaultValue=""><option value="" disabled>Выберите кабинет</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select>
          <input name="title" placeholder="Что произошло?" required /><textarea name="description" placeholder="Подробности" rows={3} />
          <label className="file-label">＋ Прикрепить фото<input type="file" name="photo" accept="image/png,image/jpeg,image/webp" /></label>
          <button className="primary">Отправить заявку</button>
        </form>
        <div className="issue-list">{issues.map((issue) => <article className="issue-card" key={issue.id}>
          {issue.photo && <img src={apiUrl + issue.photo} alt="Фото неисправности" />}
          <div className="issue-content"><div className="issue-top"><span>{issue.room}</span><span className={`pill status-${issue.status}`}>{statusName(issue.status)}</span></div>
            <h3>{issue.title}</h3><p>{issue.description}</p><small>{issue.author} · {new Date(issue.created_at).toLocaleString("ru-RU")}</small>
            {user.role === "admin" && <div className="issue-actions">
              <button onClick={() => void run(() => api(`/issues/${issue.id}`, { method: "PATCH", body: JSON.stringify({ status: "in_progress" }) }))}>В работе</button>
              <button onClick={() => void run(() => api(`/issues/${issue.id}`, { method: "PATCH", body: JSON.stringify({ status: "done" }) }))}>Решено</button>
            </div>}
          </div>
        </article>)}</div>
        {!issues.length && <Empty text="Заявок пока нет." />}
      </>}

      {tab === "schedule" && <>
        {user.role === "admin" && <form className="form-card schedule-form" onSubmit={scheduleForm}>
          <div className="form-title">Добавить занятие</div><input name="subject" placeholder="Предмет / занятие" required />
          <input name="group_name" placeholder="Группа / класс" />
          <select name="room_id" required defaultValue=""><option value="" disabled>Кабинет</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select>
          <select name="teacher_id" required defaultValue=""><option value="" disabled>Преподаватель</option>{users.filter((item) => item.role === "teacher").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <select name="weekday">{days.map((day, index) => <option key={day} value={index}>{day}</option>)}</select>
          <input name="start_time" type="time" required /><input name="end_time" type="time" required />
          <button className="primary">Добавить</button>
        </form>}
        <div className="schedule-list">{days.map((day, index) => {
          const dayLessons = lessons.filter((item) => item.weekday === index);
          if (!dayLessons.length) return null;
          return <section className="day-section" key={day}><h3>{day}</h3>{dayLessons.map((item) => <article className="lesson-card" key={item.id}>
            <div className="lesson-time">{item.start_time}<span>{item.end_time}</span></div>
            <div className="lesson-info"><b>{item.subject}</b><span>{item.group_name || "Без группы"} · Кабинет {item.room}</span><small>{item.teacher}</small></div>
            {user.role === "admin" && <button className="delete-button" onClick={() => void run(() => api(`/schedule/${item.id}`, { method: "DELETE" }))}>Удалить</button>}
          </article>)}</section>;
        })}</div>
        {!lessons.length && <Empty text="Расписание пока не добавлено." />}
      </>}

      {tab === "history" && <div className="list-card">{events.map((event) => <div className="history-row" key={event.id}>
        <div className={event.action === "checkout" ? "history-icon out" : "history-icon in"}>{event.action === "checkout" ? "↗" : "↙"}</div>
        <div className="row-main"><b>{event.action === "checkout" ? "Получение ключа" : "Возврат ключа"}</b>
          <span>{event.key} · {event.room}</span><small>{event.user}{event.note ? " · " + event.note : ""}</small></div>
        <time>{event.created_at ? new Date(event.created_at).toLocaleString("ru-RU") : ""}</time>
      </div>)}{!events.length && <Empty text="Операций пока нет." />}</div>}

      {tab === "users" && user.role === "admin" && <>
        <form className="form-card inline-form" onSubmit={userForm}><div className="form-title">Добавить сотрудника</div>
          <input name="name" placeholder="Имя сотрудника" required /><input name="telegram_id" type="number" placeholder="Telegram ID" required />
          <select name="role"><option value="teacher">Преподаватель</option><option value="admin">Администратор</option></select>
          <button className="primary">Добавить</button>
        </form>
        <div className="list-card">{users.map((item) => <div className="user-row" key={item.id}>
          <div className="avatar">{item.name.slice(0, 1).toUpperCase()}</div><div className="row-main"><b>{item.name}</b><span>Telegram ID: {item.telegram_id}</span></div>
          <span className="pill available">{item.role === "admin" ? "Администратор" : "Преподаватель"}</span>
        </div>)}</div>
      </>}

      <footer className="footer">ROOMFLOW <span>Система управления учебными пространствами</span></footer>
    </main>
  </div>;
}

function Stat({ label, value, icon }: { label: string; value: number; icon: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>В текущем учреждении</small></div>;
}
function Empty({ text }: { text: string }) { return <div className="empty"><span>⌁</span><p>{text}</p></div>; }
function statusName(status: string) {
  return ({ new: "Новая", in_progress: "В работе", done: "Решена" } as Record<string, string>)[status] || status;
}
export default App;
