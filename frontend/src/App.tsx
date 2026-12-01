function App() {
  return (
    <main className="page">
      <section className="welcome">
        <div className="brand">
          <span className="brand-mark">R</span>
          <span>RoomFlow</span>
        </div>

        <div className="welcome-content">
          <p className="eyebrow">УПРАВЛЕНИЕ ПРОСТРАНСТВОМ</p>
          <h1>Все кабинеты<br />под контролем.</h1>
          <p className="description">
            Управление аудиториями, ключами и учебным расписанием
            в одном рабочем пространстве.
          </p>
          <div className="status">
            <span className="status-dot" />
            Интерфейс RoomFlow готовится к работе
          </div>
        </div>

        <div className="welcome-footer">ROOMFLOW · 2026</div>
      </section>
    </main>
  );
}

export default App;
