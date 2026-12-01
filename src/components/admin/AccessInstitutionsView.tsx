import React, { useState } from 'react';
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
} from '@phosphor-icons/react';
import type {
  Institution,
  TelegramBotStatus,
  UserProfile,
  UserRole,
} from '../../types/roomflow.ts';
import { ROLE_LABELS } from '../../utils/formatters.ts';

interface AccessInstitutionsViewProps {
  institutions: Institution[];
  users: UserProfile[];
  currentUser: UserProfile;
  onCreateInstitution: (payload: {
    name: string;
    shortName: string;
    address: string;
    building: string;
    floorsCount: number;
  }) => Promise<void>;
  onCreateUser: (payload: {
    fullName: string;
    email: string;
    telegramHandle: string;
    role: UserRole;
    department: string;
    institutionIds: string[];
    password?: string;
  }) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onUpdateUserRole: (
    userId: string,
    patch: { role?: UserRole; institutionIds?: string[] },
  ) => Promise<void>;
  onResetEmpty: () => Promise<void>;
  telegramStatus: TelegramBotStatus | null;
  onConfigureTelegramBot: (token: string) => Promise<void>;
  onDisconnectTelegramBot: () => Promise<void>;
  onOpenMiniAppSurface: () => void;
}

export const AccessInstitutionsView: React.FC<AccessInstitutionsViewProps> = ({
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
  const [userRole, setUserRole] = useState<UserRole>('teacher');
  const [userInstIds, setUserInstIds] = useState<string[]>([]);
  const [userPassword, setUserPassword] = useState('');
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [botTokenInput, setBotTokenInput] = useState('');
  const [botBusy, setBotBusy] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isSuperAdmin = currentUser.role === 'super_admin';

  const handleCreate = async (e: React.FormEvent) => {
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

  const handleCreateUser = async (e: React.FormEvent) => {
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

  const toggleUserInst = async (user: UserProfile, instId: string) => {
    const exists = user.institutionIds.includes(instId);
    const next = exists
      ? user.institutionIds.filter((id) => id !== instId)
      : [...user.institutionIds, instId];
    if (next.length === 0) return;
    await onUpdateUserRole(user.id, { institutionIds: next });
  };

  const toggleNewUserInst = (instId: string) => {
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

  const handleConnectBot = async (e: React.FormEvent) => {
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
    if (!telegramStatus?.miniAppUrl) return;
    try {
      await navigator.clipboard.writeText(telegramStatus.miniAppUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-6">
      {/* Institutions Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-4 py-3">
          <div className="flex items-center gap-2">
            <Buildings weight="regular" className="h-4 w-4 text-[#1F487E]" />
            <h3 className="font-display text-sm font-bold text-[#1C2026]">
              Учебные корпуса
            </h3>
          </div>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F487E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68] whitespace-nowrap shrink-0"
            >
              <Plus weight="regular" className="h-3.5 w-3.5" />
              Добавить корпус
            </button>
          )}
        </div>

        {showCreate && isSuperAdmin && (
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Полное наименование корпуса"
              className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none lg:col-span-2"
              required
            />
            <input
              type="text"
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              placeholder="Краткое название (напр. Корпус №1)"
              className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              required
            />
            <input
              type="text"
              value={building}
              onChange={(e) => setBuilding(e.target.value)}
              placeholder="Здание / Блок"
              className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              required
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Фактический адрес"
              className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none sm:col-span-2 lg:col-span-3"
              required
            />
            <input
              type="number"
              min={1}
              max={20}
              value={floorsCount}
              onChange={(e) => setFloorsCount(Number(e.target.value))}
              placeholder="Этажей"
              className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-xs text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[34px] rounded-md bg-[#1E6B4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#18573D] disabled:opacity-50"
            >
              {submitting ? 'Сохранение...' : 'Создать корпус'}
            </button>
          </form>
        )}

        {institutions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#B8B2A6] bg-[#F7F6F2] px-6 py-8 text-center">
            <p className="text-sm font-medium text-[#1C2026]">
              Учебные корпуса ещё не добавлены.
            </p>
            <p className="mt-1 text-xs text-[#5C626B]">
              Заполните форму выше, чтобы создать первый корпус и начать добавлять аудитории.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {institutions.map((inst) => (
              <div key={inst.id} className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#5C626B]">
                  <span>{inst.building}</span>
                  <span className="rounded border border-[#D5D0C7] bg-[#EFECE6] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1C2026] tabular-nums">
                    {inst.floorsCount} эт.
                  </span>
                </div>
                <h4 className="mt-2 font-display text-base font-bold text-[#1C2026]">
                  {inst.name}
                </h4>
                <div className="mt-1 text-xs text-[#5C626B]">{inst.address}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Staff & Access Matrix */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck weight="regular" className="h-4 w-4 text-[#1F487E]" />
            <h3 className="font-display text-sm font-bold text-[#1C2026]">
              Штат сотрудников и права доступа
            </h3>
          </div>
          {isSuperAdmin ? (
            <button
              type="button"
              onClick={() => setShowAddUser((v) => !v)}
              className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F487E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68] whitespace-nowrap shrink-0"
            >
              <UserPlus weight="regular" className="h-4 w-4" />
              Добавить сотрудника
            </button>
          ) : (
            <span className="text-xs text-[#5C626B]">
              Управление составом и ролями доступно только руководителю
            </span>
          )}
        </div>

        {showAddUser && isSuperAdmin && (
          <form
            onSubmit={handleCreateUser}
            className="space-y-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                value={userFullName}
                onChange={(e) => setUserFullName(e.target.value)}
                placeholder="ФИО сотрудника"
                className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                required
              />
              <input
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                placeholder="Служебный email (напр. ivanov@edu.ru)"
                className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                required
              />
              <input
                type="text"
                value={userTelegram}
                onChange={(e) => setUserTelegram(e.target.value)}
                placeholder="Telegram (@username)"
                className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              />
              <input
                type="text"
                value={userDepartment}
                onChange={(e) => setUserDepartment(e.target.value)}
                placeholder="Кафедра / служба (необязательно)"
                className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              />
              <select
                value={userRole}
                onChange={(e) => setUserRole(e.target.value as UserRole)}
                className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs font-medium text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              >
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              <input
                type="password"
                value={userPassword}
                onChange={(e) => setUserPassword(e.target.value)}
                placeholder="Пароль (по умолчанию roomflow2026)"
                className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              />
            </div>

            {institutions.length > 0 && userRole !== 'super_admin' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-[#5C626B]">Доступ к корпусам:</span>
                {institutions.map((inst) => {
                  const selected = userInstIds.includes(inst.id);
                  return (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => toggleNewUserInst(inst.id)}
                      className={`min-h-[28px] rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'border-[#1F487E] bg-[#E9EFF7] text-[#1F487E]'
                          : 'border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#5C626B] hover:border-[#B8B2A6]'
                      }`}
                    >
                      {inst.shortName}
                    </button>
                  );
                })}
              </div>
            )}

            {userError && (
              <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3 py-2 text-xs font-semibold text-[#A82828]">
                {userError}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#D5D0C7] pt-3">
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="min-h-[34px] rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-4 py-1.5 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={userSubmitting}
                className="min-h-[34px] rounded-md bg-[#1E6B4B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#18573D] disabled:opacity-50"
              >
                {userSubmitting ? 'Сохранение...' : 'Создать профиль'}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5D0C7] bg-[#EFECE6] text-[#5C626B]">
                  <th className="px-4 py-3 font-semibold">Сотрудник</th>
                  <th className="px-4 py-3 font-semibold">Контакты</th>
                  <th className="px-4 py-3 font-semibold">Роль в системе</th>
                  <th className="px-4 py-3 font-semibold">Доступные корпуса</th>
                  {isSuperAdmin && <th className="px-4 py-3 text-right font-semibold">Действие</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5D0C7]">
                {users.map((u) => (
                  <tr key={u.id} className="transition-colors hover:bg-[#EAE7E1]/50">
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-semibold text-[#1C2026]">{u.fullName}</div>
                      <div className="mt-0.5 text-[11px] text-[#5C626B]">{u.department}</div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-[#1F487E]">{u.telegramHandle}</span>
                        {u.telegramLinked && (
                          <span className="rounded border border-[#1E6B4B]/30 bg-[#EAF4EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1E6B4B]">
                            Бот привязан
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#5C626B]">{u.email}</div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      {isSuperAdmin && u.id !== currentUser.id ? (
                        <select
                          value={u.role}
                          onChange={(e) =>
                            onUpdateUserRole(u.id, { role: e.target.value as UserRole })
                          }
                          className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-2.5 py-1.5 text-xs font-medium text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                        >
                          {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-semibold text-[#1C2026]">{ROLE_LABELS[u.role]}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      {institutions.length === 0 ? (
                        <span className="text-[#8B857A]">Корпуса ещё не созданы</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {institutions.map((inst) => {
                            const enabled =
                              u.role === 'super_admin' || u.institutionIds.includes(inst.id);
                            return (
                              <button
                                key={inst.id}
                                type="button"
                                disabled={!isSuperAdmin || u.role === 'super_admin'}
                                onClick={() => toggleUserInst(u, inst.id)}
                                className={`min-h-[28px] rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  enabled
                                    ? 'border-[#1F487E]/40 bg-[#E9EFF7] text-[#1F487E]'
                                    : 'border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#5C626B] hover:border-[#B8B2A6]'
                                }`}
                              >
                                {inst.shortName}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    {isSuperAdmin && (
                      <td className="px-4 py-3.5 text-right align-top">
                        {u.id !== currentUser.id ? (
                          <button
                            type="button"
                            onClick={() => onDeleteUser(u.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#D5D0C7] bg-[#F7F6F2] text-[#5C626B] hover:border-[#A82828]/50 hover:bg-[#F9EAEA] hover:text-[#A82828]"
                            aria-label="Удалить сотрудника"
                          >
                            <Trash weight="regular" className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#8B857A]">Вы</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Telegram Mini App Bot Integration */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-4 py-3">
          <div className="flex items-center gap-2">
            <PaperPlaneTilt weight="regular" className="h-4 w-4 text-[#1F487E]" />
            <h3 className="font-display text-sm font-bold text-[#1C2026]">
              Telegram-бот и Mini App
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {telegramStatus?.connected ? (
              <span className="rounded border border-[#1E6B4B]/30 bg-[#EAF4EF] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#1E6B4B]">
                Активен {telegramStatus.botUsername} ({telegramStatus.mode})
              </span>
            ) : (
              <span className="rounded border border-[#D5D0C7] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-semibold text-[#5C626B]">
                Ожидает подключения токена
              </span>
            )}
            <button
              type="button"
              onClick={onOpenMiniAppSurface}
              className="flex min-h-[30px] items-center gap-1.5 rounded-md border border-[#D5D0C7] bg-[#EFECE6] px-3 py-1 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
            >
              <DeviceMobile weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
              Открыть Mini App
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-5 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#1C2026]">
              URL веб-приложения для Telegram (@BotFather)
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={telegramStatus?.miniAppUrl || `${window.location.origin}/?surface=miniapp`}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-xs text-[#1C2026] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyMiniAppUrl()}
                className="flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-3 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
              >
                {copiedUrl ? (
                  <>
                    <Check weight="bold" className="h-3.5 w-3.5 text-[#1E6B4B]" />
                    Скопировано
                  </>
                ) : (
                  <>
                    <Copy weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
                    Копировать
                  </>
                )}
              </button>
            </div>
            <ol className="list-inside list-decimal space-y-1 text-xs leading-relaxed text-[#5C626B]">
              <li>Создайте бота в Telegram через @BotFather (команда /newbot) и получите токен.</li>
              <li>Подключите токен в форме справа (или задайте секрет TELEGRAM_BOT_TOKEN).</li>
              <li>Бот автоматически настроит кнопку меню RoomFlow и команды /start, /keys, /rooms.</li>
            </ol>
          </div>

          {isSuperAdmin ? (
            <div className="space-y-3 border-t border-[#D5D0C7] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
              <div className="text-xs font-semibold text-[#1C2026]">
                Подключение бота к серверу
              </div>
              {telegramStatus?.source === 'env' ? (
                <div className="rounded-md border border-[#1E6B4B]/30 bg-[#EAF4EF] p-3 text-xs text-[#1E6B4B]">
                  Бот подключён через переменную окружения сервера TELEGRAM_BOT_TOKEN (
                  <span className="font-mono font-semibold">{telegramStatus.botUsername || '...'}</span>).
                </div>
              ) : (
                <form onSubmit={handleConnectBot} className="space-y-2.5">
                  <input
                    type="password"
                    value={botTokenInput}
                    onChange={(e) => setBotTokenInput(e.target.value)}
                    placeholder="Вставьте токен от @BotFather (123456:ABC...)"
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    required
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={botBusy}
                      className="min-h-[34px] rounded-md bg-[#1F487E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68] disabled:opacity-50"
                    >
                      {botBusy ? 'Подключение...' : 'Подключить бота'}
                    </button>
                    {telegramStatus?.connected && telegramStatus.source === 'runtime' && (
                      <button
                        type="button"
                        disabled={botBusy}
                        onClick={() => void handleDisconnectBot()}
                        className="min-h-[34px] rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3.5 py-1.5 text-xs font-semibold text-[#A82828] hover:bg-[#F4DADA]"
                      >
                        Отключить
                      </button>
                    )}
                  </div>
                </form>
              )}

              {(botError || telegramStatus?.lastError) && (
                <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3 py-2 text-xs font-semibold text-[#A82828]">
                  {botError || telegramStatus?.lastError}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-[#5C626B]">
              Подключение токена Telegram-бота доступно только администратору системы.
            </div>
          )}
        </div>
      </section>

      {/* Reset Database for Testing */}
      {isSuperAdmin && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-4 py-3">
          <div>
            <div className="text-xs font-semibold text-[#1C2026]">
              Очистка тестовых данных
            </div>
            <div className="text-[11px] text-[#5C626B]">
              Удалить все корпуса, аудитории, ключи, расписание, заявки и созданных сотрудников для повторного тестирования с нуля.
            </div>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[32px] rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3.5 py-1.5 text-xs font-semibold text-[#A82828] hover:bg-[#F4DADA]"
            >
              Очистить приложение
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[32px] rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-3 py-1 text-xs font-semibold text-[#1C2026]"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetConfirm}
                className="min-h-[32px] rounded-md bg-[#A82828] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#8E2020] disabled:opacity-50"
              >
                {resetting ? 'Очистка...' : 'Подтвердить очистку'}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
