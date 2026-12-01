import { html, useState } from '/vendor/react-runtime.js';
import {
  Buildings,
  Check,
  Copy,
  DeviceMobile,
  PaperPlaneTilt,
  Plus,
  ShieldCheck,
  Trash,
  UserPlus,
  WarningCircle,
} from '../Icons.js';
import { ROLE_LABELS } from '../../utils/formatters.js';

export const AccessInstitutionsView = ({
  institutions,
  users,
  currentUser,
  onCreateInstitution,
  onCreateUser,
  onDeleteUser,
  onUpdateUserRole,
  onResetEmpty,
  telegramStatus,
  onConfigureTelegramBot,
  onDisconnectTelegramBot,
  onOpenMiniAppSurface,
}) => {
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [address, setAddress] = useState('');
  const [building, setBuilding] = useState('');
  const [floorsCount, setFloorsCount] = useState(3);
  const [submitting, setSubmitting] = useState(false);
  const [showCreate, setShowCreate] = useState(institutions.length === 0);

  const [showAddUser, setShowAddUser] = useState(false);
  const [userFullName, setUserFullName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userTelegram, setUserTelegram] = useState('');
  const [userDepartment, setUserDepartment] = useState('');
  const [userRole, setUserRole] = useState('teacher');
  const [userInstIds, setUserInstIds] = useState([]);
  const [userPassword, setUserPassword] = useState('');
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [userError, setUserError] = useState(null);

  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [botTokenInput, setBotTokenInput] = useState('');
  const [botBusy, setBotBusy] = useState(false);
  const [botError, setBotError] = useState(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isSuperAdmin = currentUser.role === 'super_admin';

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateInstitution({ name, shortName, address, building, floorsCount });
      setName('');
      setShortName('');
      setAddress('');
      setBuilding('');
      setShowCreate(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserSubmitting(true);
    setUserError(null);
    try {
      await onCreateUser({
        fullName: userFullName,
        email: userEmail,
        telegramHandle: userTelegram,
        role: userRole,
        department: userDepartment,
        institutionIds:
          userInstIds.length > 0
            ? userInstIds
            : institutions.slice(0, 1).map((i) => i.id),
        password: userPassword || undefined,
      });
      setUserFullName('');
      setUserEmail('');
      setUserTelegram('');
      setUserDepartment('');
      setUserPassword('');
      setUserInstIds([]);
      setShowAddUser(false);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Не удалось добавить сотрудника');
    } finally {
      setUserSubmitting(false);
    }
  };

  const toggleUserInst = async (user, instId) => {
    const exists = user.institutionIds.includes(instId);
    const next = exists
      ? user.institutionIds.filter((id) => id !== instId)
      : [...user.institutionIds, instId];
    if (next.length === 0) return;
    await onUpdateUserRole(user.id, { institutionIds: next });
  };

  const toggleNewUserInst = (instId) => {
    setUserInstIds((prev) =>
      prev.includes(instId) ? prev.filter((id) => id !== instId) : [...prev, instId],
    );
  };

  const handleResetConfirm = async () => {
    setResetting(true);
    try {
      await onResetEmpty();
      setConfirmReset(false);
      setShowCreate(true);
    } finally {
      setResetting(false);
    }
  };

  const handleConnectBot = async (e) => {
    e.preventDefault();
    if (!botTokenInput.trim()) return;
    setBotBusy(true);
    setBotError(null);
    try {
      await onConfigureTelegramBot(botTokenInput.trim());
      setBotTokenInput('');
    } catch (err) {
      setBotError(err instanceof Error ? err.message : 'Не удалось подключить Telegram-бота');
    } finally {
      setBotBusy(false);
    }
  };

  const handleDisconnectBot = async () => {
    setBotBusy(true);
    setBotError(null);
    try {
      await onDisconnectTelegramBot();
    } finally {
      setBotBusy(false);
    }
  };

  const handleCopyMiniAppUrl = async () => {
    const targetUrl = telegramStatus?.miniAppUrl || `${window.location.origin}/?surface=miniapp`;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const miniAppUrlValue =
    telegramStatus?.miniAppUrl || `${window.location.origin}/?surface=miniapp`;

  return html`
    <div className="space-y-6">
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              <${Buildings} weight="duotone" className="h-4 w-4 shrink-0" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Учебные корпуса
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Реестр зданий, к которым привязываются аудитории и сотрудники
              </p>
            </div>
          </div>
          ${isSuperAdmin &&
          html`
            <button
              type="button"
              onClick=${() => setShowCreate((v) => !v)}
              className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <${Plus} weight="bold" className="h-3.5 w-3.5 shrink-0" />
              <span>Добавить корпус</span>
            </button>
          `}
        </div>

        ${showCreate &&
        isSuperAdmin &&
        html`
          <form
            onSubmit=${handleCreate}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              type="text"
              value=${name}
              onChange=${(e) => setName(e.target.value)}
              placeholder="Полное наименование корпуса"
              className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none lg:col-span-2"
              required
            />
            <input
              type="text"
              value=${shortName}
              onChange=${(e) => setShortName(e.target.value)}
              placeholder="Кратко (напр. Корпус №1)"
              className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              required
            />
            <input
              type="text"
              value=${building}
              onChange=${(e) => setBuilding(e.target.value)}
              placeholder="Здание / Блок"
              className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              required
            />
            <input
              type="text"
              value=${address}
              onChange=${(e) => setAddress(e.target.value)}
              placeholder="Фактический адрес"
              className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none sm:col-span-2 lg:col-span-3"
              required
            />
            <input
              type="number"
              min=${1}
              max=${20}
              value=${floorsCount}
              onChange=${(e) => setFloorsCount(Number(e.target.value))}
              placeholder="Этажей"
              className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 font-mono text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled=${submitting}
              className="min-h-[42px] rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#047857] disabled:opacity-50"
            >
              ${submitting ? 'Сохранение...' : 'Создать корпус'}
            </button>
          </form>
        `}

        ${institutions.length === 0
          ? html`
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-6 py-10 text-center">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Учебные корпуса ещё не добавлены
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Создайте первый корпус выше, чтобы начать регистрировать аудитории и ключи.
                </p>
              </div>
            `
          : html`
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                ${institutions.map(
                  (inst) => html`
                    <div
                      key=${inst.id}
                      className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                        <span className="truncate">${inst.building}</span>
                        <span className="shrink-0 font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                          ${inst.floorsCount} эт.
                        </span>
                      </div>
                      <h4 className="mt-2 font-display text-base font-bold text-[#0F172A]">
                        ${inst.name}
                      </h4>
                      <div className="mt-1 text-xs text-[#64748B]">${inst.address}</div>
                    </div>
                  `,
                )}
              </div>
            `}
      </section>

      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              <${ShieldCheck} weight="duotone" className="h-4 w-4 shrink-0" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Штат сотрудников и права доступа
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Управление ролями, привязкой Telegram и доступом к корпусам
              </p>
            </div>
          </div>
          ${isSuperAdmin
            ? html`
                <button
                  type="button"
                  onClick=${() => setShowAddUser((v) => !v)}
                  className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap"
                >
                  <${UserPlus} weight="bold" className="h-4 w-4 shrink-0" />
                  <span>Добавить сотрудника</span>
                </button>
              `
            : html`
                <span className="text-xs text-[#64748B]">
                  Управление составом доступно только руководителю
                </span>
              `}
        </div>

        ${showAddUser &&
        isSuperAdmin &&
        html`
          <form
            onSubmit=${handleCreateUser}
            className="space-y-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                value=${userFullName}
                onChange=${(e) => setUserFullName(e.target.value)}
                placeholder="ФИО сотрудника"
                className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                required
              />
              <input
                type="email"
                value=${userEmail}
                onChange=${(e) => setUserEmail(e.target.value)}
                placeholder="Служебный email (ivanov@edu.ru)"
                className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                required
              />
              <input
                type="text"
                value=${userTelegram}
                onChange=${(e) => setUserTelegram(e.target.value)}
                placeholder="Telegram (@username)"
                className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value=${userDepartment}
                onChange=${(e) => setUserDepartment(e.target.value)}
                placeholder="Кафедра / служба (необязательно)"
                className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <select
                value=${userRole}
                onChange=${(e) => setUserRole(e.target.value)}
                className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                ${Object.keys(ROLE_LABELS).map(
                  (role) => html`
                    <option key=${role} value=${role}>${ROLE_LABELS[role]}</option>
                  `,
                )}
              </select>
              <input
                type="password"
                value=${userPassword}
                onChange=${(e) => setUserPassword(e.target.value)}
                placeholder="Пароль (по умолч. roomflow2026)"
                className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>

            ${institutions.length > 0 &&
            userRole !== 'super_admin' &&
            html`
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-[#64748B]">Доступ к корпусам:</span>
                ${institutions.map((inst) => {
                  const selected = userInstIds.includes(inst.id);
                  return html`
                    <button
                      key=${inst.id}
                      type="button"
                      onClick=${() => toggleNewUserInst(inst.id)}
                      className=${`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1]'
                      }`}
                    >
                      ${inst.shortName}
                    </button>
                  `;
                })}
              </div>
            `}

            ${userError &&
            html`
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
                ${userError}
              </div>
            `}

            <div className="flex flex-col-reverse gap-2 border-t border-[#E2E8F0] pt-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick=${() => setShowAddUser(false)}
                className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled=${userSubmitting}
                className="min-h-[40px] rounded-xl bg-[#059669] px-5 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                ${userSubmitting ? 'Сохранение...' : 'Создать профиль'}
              </button>
            </div>
          </form>
        `}

        <div className="space-y-3 md:hidden">
          ${users.map(
            (u) => html`
              <div
                key=${u.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-bold text-[#0F172A]">
                      ${u.fullName}
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B]">
                      ${u.department || 'Администрация'}
                    </div>
                  </div>
                  ${isSuperAdmin && u.id !== currentUser.id
                    ? html`
                        <button
                          type="button"
                          onClick=${() => onDeleteUser(u.id)}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                          aria-label="Удалить сотрудника"
                        >
                          <${Trash} weight="regular" className="h-4 w-4 shrink-0" />
                        </button>
                      `
                    : html`
                        <span className="shrink-0 text-[11px] font-medium text-[#94A3B8]">
                          ${u.id === currentUser.id ? 'Текущий' : ''}
                        </span>
                      `}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="font-mono font-semibold text-[#1D4ED8]">${u.telegramHandle}</span>
                  ${u.telegramLinked &&
                  html`
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#059669]"></span>
                      Бот привязан
                    </span>
                  `}
                  <span className="truncate text-[#64748B]">${u.email}</span>
                </div>

                <div className="mt-3 space-y-2.5 border-t border-[#E2E8F0] pt-3">
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-[#64748B]">Роль</div>
                    ${isSuperAdmin && u.id !== currentUser.id
                      ? html`
                          <select
                            value=${u.role}
                            onChange=${(e) => onUpdateUserRole(u.id, { role: e.target.value })}
                            className="min-h-[40px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                          >
                            ${Object.keys(ROLE_LABELS).map(
                              (role) => html`
                                <option key=${role} value=${role}>${ROLE_LABELS[role]}</option>
                              `,
                            )}
                          </select>
                        `
                      : html`
                          <div className="text-xs font-semibold text-[#0F172A]">
                            ${ROLE_LABELS[u.role]}
                          </div>
                        `}
                  </div>

                  <div>
                    <div className="mb-1 text-[11px] font-medium text-[#64748B]">Корпуса</div>
                    ${institutions.length === 0
                      ? html`<span className="text-xs text-[#94A3B8]">Корпуса ещё не созданы</span>`
                      : html`
                          <div className="flex flex-wrap gap-1.5">
                            ${institutions.map((inst) => {
                              const enabled =
                                u.role === 'super_admin' || u.institutionIds.includes(inst.id);
                              return html`
                                <button
                                  key=${inst.id}
                                  type="button"
                                  disabled=${!isSuperAdmin || u.role === 'super_admin'}
                                  onClick=${() => toggleUserInst(u, inst.id)}
                                  className=${`min-h-[34px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    enabled
                                      ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                                  }`}
                                >
                                  ${inst.shortName}
                                </button>
                              `;
                            })}
                          </div>
                        `}
                  </div>
                </div>
              </div>
            `,
          )}
        </div>

        <div className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:block">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <th className="px-4 py-3 font-semibold">Сотрудник</th>
                  <th className="px-4 py-3 font-semibold">Контакты</th>
                  <th className="px-4 py-3 font-semibold">Роль в системе</th>
                  <th className="px-4 py-3 font-semibold">Доступные корпуса</th>
                  ${isSuperAdmin && html`<th className="px-4 py-3 text-right font-semibold">Действие</th>`}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                ${users.map(
                  (u) => html`
                    <tr key=${u.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-[#0F172A]">${u.fullName}</div>
                        <div className="mt-0.5 text-[11px] text-[#64748B]">${u.department}</div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#1D4ED8]">
                            ${u.telegramHandle}
                          </span>
                          ${u.telegramLinked &&
                          html`
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#059669]"></span>
                              Привязан
                            </span>
                          `}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#64748B]">${u.email}</div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        ${isSuperAdmin && u.id !== currentUser.id
                          ? html`
                              <select
                                value=${u.role}
                                onChange=${(e) => onUpdateUserRole(u.id, { role: e.target.value })}
                                className="min-h-[34px] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                              >
                                ${Object.keys(ROLE_LABELS).map(
                                  (role) => html`
                                    <option key=${role} value=${role}>${ROLE_LABELS[role]}</option>
                                  `,
                                )}
                              </select>
                            `
                          : html`<span className="font-semibold text-[#0F172A]">${ROLE_LABELS[u.role]}</span>`}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        ${institutions.length === 0
                          ? html`<span className="text-[#94A3B8]">Корпуса ещё не созданы</span>`
                          : html`
                              <div className="flex flex-wrap gap-1.5">
                                ${institutions.map((inst) => {
                                  const enabled =
                                    u.role === 'super_admin' || u.institutionIds.includes(inst.id);
                                  return html`
                                    <button
                                      key=${inst.id}
                                      type="button"
                                      disabled=${!isSuperAdmin || u.role === 'super_admin'}
                                      onClick=${() => toggleUserInst(u, inst.id)}
                                      className=${`min-h-[28px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                        enabled
                                          ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1]'
                                      }`}
                                    >
                                      ${inst.shortName}
                                    </button>
                                  `;
                                })}
                              </div>
                            `}
                      </td>
                      ${isSuperAdmin &&
                      html`
                        <td className="px-4 py-3.5 text-right align-top">
                          ${u.id !== currentUser.id
                            ? html`
                                <button
                                  type="button"
                                  onClick=${() => onDeleteUser(u.id)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                                  aria-label="Удалить сотрудника"
                                >
                                  <${Trash} weight="regular" className="h-4 w-4 shrink-0" />
                                </button>
                              `
                            : html`<span className="text-[11px] text-[#94A3B8]">Вы</span>`}
                        </td>
                      `}
                    </tr>
                  `,
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              <${PaperPlaneTilt} weight="duotone" className="h-4 w-4 shrink-0" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Python Telegram-бот и Mini App
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Обработка команд (/start, /keys, /rooms) и WebApp через Python-сервис
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <span
                className=${`h-2 w-2 rounded-full ${
                  telegramStatus?.connected ? 'bg-[#059669]' : 'bg-[#94A3B8]'
                }`}
              ></span>
              ${telegramStatus?.connected
                ? html`
                    <span className="font-mono text-[#059669]">
                      ${telegramStatus.botUsername} · ${telegramStatus.mode}
                    </span>
                  `
                : html`<span className="text-[#64748B]">Ожидает подключения токена</span>`}
            </span>
            <button
              type="button"
              onClick=${onOpenMiniAppSurface}
              className="flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] whitespace-nowrap"
            >
              <${DeviceMobile} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>Открыть Mini App</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:grid-cols-2">
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#0F172A]">
              URL веб-приложения для Telegram (@BotFather)
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                readOnly
                value=${miniAppUrlValue}
                className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 font-mono text-xs text-[#0F172A] focus:outline-none"
              />
              <button
                type="button"
                onClick=${() => void handleCopyMiniAppUrl()}
                className="flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                ${copiedUrl
                  ? html`
                      <>
                        <${Check} weight="bold" className="h-4 w-4 shrink-0 text-[#059669]" />
                        <span>Скопировано</span>
                      </>
                    `
                  : html`
                      <>
                        <${Copy} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                        <span>Копировать</span>
                      </>
                    `}
              </button>
            </div>
            <ol className="list-inside list-decimal space-y-1.5 text-xs leading-relaxed text-[#64748B]">
              <li>Создайте бота в Telegram через @BotFather (/newbot) и скопируйте токен.</li>
              <li>Подключите токен справа — Python-служба запустит long-polling или webhook автоматически.</li>
              <li>Кнопка запуска Mini App и команды /start, /keys, /rooms, /help настроятся сразу.</li>
            </ol>
          </div>

          ${isSuperAdmin
            ? html`
                <div className="space-y-3 border-t border-[#E2E8F0] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Подключение токена к Python-боту
                  </div>
                  ${telegramStatus?.source === 'env'
                    ? html`
                        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#065F46]">
                          Бот запущен через переменную окружения сервера TELEGRAM_BOT_TOKEN (
                          <span className="font-mono font-semibold">
                            ${telegramStatus.botUsername || '...'}
                          </span>
                          ).
                        </div>
                      `
                    : html`
                        <form onSubmit=${handleConnectBot} className="space-y-2.5">
                          <input
                            type="password"
                            value=${botTokenInput}
                            onChange=${(e) => setBotTokenInput(e.target.value)}
                            placeholder="Вставьте токен от @BotFather (123456:ABC...)"
                            className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                            required
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="submit"
                              disabled=${botBusy}
                              className="min-h-[40px] rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
                            >
                              ${botBusy ? 'Подключение...' : 'Подключить бота'}
                            </button>
                            ${telegramStatus?.connected &&
                            telegramStatus.source === 'runtime' &&
                            html`
                              <button
                                type="button"
                                disabled=${botBusy}
                                onClick=${() => void handleDisconnectBot()}
                                className="min-h-[40px] rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                              >
                                Отключить
                              </button>
                            `}
                          </div>
                        </form>
                      `}

                  ${(botError || telegramStatus?.lastError) &&
                  html`
                    <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
                      ${botError || telegramStatus?.lastError}
                    </div>
                  `}
                </div>
              `
            : html`
                <div className="flex items-center text-xs text-[#64748B]">
                  Подключение токена Telegram-бота доступно только администратору системы.
                </div>
              `}
        </div>
      </section>

      ${isSuperAdmin &&
      html`
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <${WarningCircle} weight="regular" className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            <div>
              <div className="text-xs font-semibold text-[#0F172A]">Очистка тестовых данных</div>
              <div className="mt-0.5 text-[11px] text-[#64748B]">
                Удалить все корпуса, аудитории, ключи, расписание, заявки и созданных сотрудников для повторного теста с нуля.
              </div>
            </div>
          </div>

          ${!confirmReset
            ? html`
                <button
                  type="button"
                  onClick=${() => setConfirmReset(true)}
                  className="min-h-[40px] shrink-0 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] whitespace-nowrap"
                >
                  Очистить приложение
                </button>
              `
            : html`
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick=${() => setConfirmReset(false)}
                    className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    disabled=${resetting}
                    onClick=${handleResetConfirm}
                    className="min-h-[40px] rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                  >
                    ${resetting ? 'Очистка...' : 'Подтвердить очистку'}
                  </button>
                </div>
              `}
        </section>
      `}
    </div>
  `;
};
