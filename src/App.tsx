import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Buildings,
  CalendarBlank,
  ClipboardText,
  Compass,
  DeviceMobile,
  Key,
  Plus,
  ShieldCheck,
  UserSwitch,
  Wrench,
} from '@phosphor-icons/react';
import { roomFlowApi } from './api/client.ts';
import { AccessInstitutionsView } from './components/admin/AccessInstitutionsView.tsx';
import { AuditReportsView } from './components/admin/AuditReportsView.tsx';
import { DefectsView } from './components/admin/DefectsView.tsx';
import { KeysConsoleView } from './components/admin/KeysConsoleView.tsx';
import { NotificationsView } from './components/admin/NotificationsView.tsx';
import { OverviewRoomsView } from './components/admin/OverviewRoomsView.tsx';
import { RoomDetailDrawer } from './components/admin/RoomDetailDrawer.tsx';
import { ScheduleView } from './components/admin/ScheduleView.tsx';
import { TelegramMiniAppView } from './components/miniapp/TelegramMiniAppView.tsx';
import { AuthModal } from './components/modals/AuthModal.tsx';
import { DefectCreateModal } from './components/modals/DefectCreateModal.tsx';
import { KeyActionModal, type KeyModalMode } from './components/modals/KeyActionModal.tsx';
import { RoomCreateModal } from './components/modals/RoomCreateModal.tsx';
import type {
  DefectCategory,
  DefectPriority,
  DefectStatus,
  KeyAsset,
  Room,
  RoomType,
  TelegramBotStatus,
  UserProfile,
  UserRole,
  WorkspaceSnapshot,
} from './types/roomflow.ts';
import { ROLE_LABELS, getInitials } from './utils/formatters.ts';

function getTelegramInitData(): string {
  if (typeof window === 'undefined') return '';
  return (
    (
      window as unknown as {
        Telegram?: { WebApp?: { initData?: string } };
      }
    )?.Telegram?.WebApp?.initData || ''
  );
}

function isMiniAppSurfaceRequested(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('surface') === 'miniapp' || Boolean(getTelegramInitData());
}

type AdminSection =
  | 'overview'
  | 'keys'
  | 'schedule'
  | 'defects'
  | 'notifications'
  | 'audit'
  | 'access';

type AppSurface = 'admin' | 'miniapp';

export default function App() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [demoProfiles, setDemoProfiles] = useState<UserProfile[]>([]);
  const [telegramStatus, setTelegramStatus] = useState<TelegramBotStatus | null>(null);
  const [selectedInstitutionId, setSelectedInstitutionId] = useState<string>('all');
  const [surface, setSurface] = useState<AppSurface>(() =>
    isMiniAppSurfaceRequested() ? 'miniapp' : 'admin',
  );
  const [isStandaloneTelegram, setIsStandaloneTelegram] = useState<boolean>(() =>
    Boolean(getTelegramInitData()),
  );
  const [needsTelegramBind, setNeedsTelegramBind] = useState(false);
  const [bindEmail, setBindEmail] = useState('');
  const [bindPassword, setBindPassword] = useState('');
  const [bindError, setBindError] = useState<string | null>(null);
  const [bindBusy, setBindBusy] = useState(false);

  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [keyModalState, setKeyModalState] = useState<{
    mode: KeyModalMode;
    keyAsset: KeyAsset;
  } | null>(null);
  const [showRoomCreate, setShowRoomCreate] = useState(false);
  const [defectModalRoomId, setDefectModalRoomId] = useState<string | null>(null);
  const [showDefectCreate, setShowDefectCreate] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const notifyBanner = useCallback((msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => setBannerMessage(null), 3500);
  }, []);

  const loadWorkspace = useCallback(async (instId?: string) => {
    const data = await roomFlowApi.getWorkspace(instId);
    setSnapshot(data);
    setSelectedInstitutionId(data.selectedInstitutionId);
    return data;
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const tgInitData = getTelegramInitData();
        let session;
        if (tgInitData) {
          setIsStandaloneTelegram(true);
          setSurface('miniapp');
          try {
            session = await roomFlowApi.loginWithTelegramWebApp(tgInitData);
          } catch (err) {
            if (!active) return;
            setNeedsTelegramBind(true);
            setBindError(err instanceof Error ? err.message : null);
            setLoading(false);
            return;
          }
        } else {
          session = await roomFlowApi.bootstrapSession();
        }

        const [ws, profiles, tgStatus] = await Promise.all([
          roomFlowApi.getWorkspace(
            session.user.role === 'super_admin' ? 'all' : session.user.institutionIds[0],
          ),
          session.demoSwitchEnabled ? roomFlowApi.listDemoProfiles() : Promise.resolve([]),
          roomFlowApi.getTelegramStatus().catch(() => null),
        ]);
        if (!active) return;
        setSnapshot(ws);
        setSelectedInstitutionId(ws.selectedInstitutionId);
        setDemoProfiles(profiles);
        setTelegramStatus(tgStatus);
      } catch (err) {
        if (!active) return;
        setFatalError(
          err instanceof Error ? err.message : 'Не удалось подключиться к серверу RoomFlow',
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(
    async (instId?: string) => {
      const ws = await loadWorkspace(instId ?? selectedInstitutionId);
      const [profiles, tgStatus] = await Promise.all([
        ws.demoSwitchEnabled ? roomFlowApi.listDemoProfiles() : Promise.resolve([]),
        roomFlowApi.getTelegramStatus().catch(() => null),
      ]);
      if (ws.demoSwitchEnabled) setDemoProfiles(profiles);
      if (tgStatus) setTelegramStatus(tgStatus);
    },
    [loadWorkspace, selectedInstitutionId],
  );

  const handleSelectInstitution = async (instId: string) => {
    setSelectedInstitutionId(instId);
    await loadWorkspace(instId);
  };

  const handleSwitchProfile = async (userId: string) => {
    const session = await roomFlowApi.switchProfile(userId);
    const nextInst =
      session.user.role === 'super_admin' ? 'all' : session.user.institutionIds[0];
    await loadWorkspace(nextInst);
    if (session.user.role === 'teacher') {
      setSurface('miniapp');
    } else if (session.user.role === 'technician') {
      setSurface('admin');
      setSection('defects');
    } else {
      setSurface('admin');
    }
    notifyBanner(`Активный профиль: ${session.user.fullName} (${ROLE_LABELS[session.user.role]})`);
  };

  const handleLogin = async (email: string, password: string) => {
    const session = await roomFlowApi.login(email, password);
    const nextInst =
      session.user.role === 'super_admin' ? 'all' : session.user.institutionIds[0];
    await loadWorkspace(nextInst);
    notifyBanner(`Выполнен вход: ${session.user.fullName}`);
  };

  const handleIssueKey = async (
    keyId: string,
    holderId: string,
    expectedMinutes: number,
    note?: string,
  ) => {
    await roomFlowApi.issueKey(keyId, holderId, expectedMinutes, note);
    await refresh();
    notifyBanner('Выдача ключа зарегистрирована в журнале');
  };

  const handleTransferKey = async (keyId: string, toUserId: string, note?: string) => {
    await roomFlowApi.transferKey(keyId, toUserId, note);
    await refresh();
    notifyBanner('Передача ключа оформлена');
  };

  const handleReturnKey = async (keyId: string, note?: string) => {
    await roomFlowApi.returnKey(keyId, note);
    await refresh();
    notifyBanner('Возврат ключа на вахту подтверждён');
  };

  const handleFlagOverdue = async (keyId: string) => {
    await roomFlowApi.flagKeyOverdue(keyId);
    await refresh();
    notifyBanner('Зафиксирована просрочка возврата, оповещение отправлено');
  };

  const handleCreateRoom = async (payload: {
    institutionId: string;
    number: string;
    name: string;
    building: string;
    floor: number;
    capacity: number;
    type: RoomType;
    responsibleTeacherId: string | null;
    equipmentSummary: string[];
  }) => {
    await roomFlowApi.createRoom(payload);
    await refresh();
    notifyBanner(`Аудитория ${payload.number} и ключ внесены в реестр`);
  };

  const handleUpdateRoom = async (
    roomId: string,
    patch: { status?: 'active' | 'maintenance'; responsibleTeacherId?: string | null },
  ) => {
    await roomFlowApi.updateRoom(roomId, patch);
    await refresh();
    notifyBanner('Сведения об аудитории обновлены');
  };

  const handleCreateScheduleSlot = async (payload: {
    institutionId: string;
    roomId: string;
    teacherId: string;
    startTime: string;
    endTime: string;
    subject: string;
    groupName: string;
    slotState: 'completed' | 'active' | 'upcoming';
  }) => {
    await roomFlowApi.createScheduleSlot(payload);
    await refresh();
    notifyBanner('Занятие добавлено в расписание');
  };

  const handleMoveScheduleSlot = async (slotId: string, targetRoomId: string) => {
    await roomFlowApi.updateScheduleSlot(slotId, { roomId: targetRoomId });
    await refresh();
    const targetRoom = snapshot?.rooms.find((r) => r.id === targetRoomId);
    notifyBanner(
      targetRoom
        ? `Занятие перенесено в ауд. ${targetRoom.number}`
        : 'Занятие перенесено в другую аудиторию',
    );
  };

  const handleDeleteScheduleSlot = async (slotId: string) => {
    await roomFlowApi.deleteScheduleSlot(slotId);
    await refresh();
    notifyBanner('Занятие удалено из расписания');
  };

  const handleCreateDefect = async (payload: {
    roomId: string;
    category: DefectCategory;
    priority: DefectPriority;
    description: string;
    photoDataUrl?: string | null;
  }) => {
    await roomFlowApi.createDefect(payload);
    await refresh();
    notifyBanner('Заявка передана в техническую службу (АХЧ)');
  };

  const handleUpdateDefect = async (
    defectId: string,
    status: DefectStatus,
    resolutionNote?: string,
  ) => {
    await roomFlowApi.updateDefect(defectId, status, resolutionNote);
    await refresh();
    notifyBanner('Статус заявки АХЧ обновлён');
  };

  const handleSendQuickReminder = async (room: Room, holder: UserProfile) => {
    await roomFlowApi.sendReminder({
      institutionId: room.institutionId,
      recipientUserId: holder.id,
      roomId: room.id,
      title: `Возврат ключа от аудитории ${room.number}`,
      message: `Уважаемый(ая) ${holder.fullName}, просим сдать ключ от аудитории ${room.number} на вахту или передать следующему преподавателю.`,
    });
    await refresh();
    notifyBanner(`Напоминание отправлено: ${holder.fullName}`);
  };

  const handleCreateReminder = async (payload: {
    institutionId: string;
    recipientUserId: string;
    roomId?: string | null;
    title: string;
    message: string;
  }) => {
    await roomFlowApi.sendReminder(payload);
    await refresh();
    notifyBanner('Уведомление отправлено');
  };

  const handleMarkNotificationRead = async (id: string) => {
    await roomFlowApi.markNotificationRead(id);
    await refresh();
  };

  const handleMarkAllRead = async () => {
    await roomFlowApi.markAllNotificationsRead();
    await refresh();
    notifyBanner('Все уведомления отмечены прочитанными');
  };

  const handleCreateInstitution = async (payload: {
    name: string;
    shortName: string;
    address: string;
    building: string;
    floorsCount: number;
  }) => {
    await roomFlowApi.createInstitution(payload);
    await refresh();
    notifyBanner(`Учебный корпус «${payload.shortName}» подключён`);
  };

  const handleUpdateUserRole = async (
    userId: string,
    patch: { role?: UserRole; institutionIds?: string[] },
  ) => {
    await roomFlowApi.updateUserRole(userId, patch);
    await refresh();
    notifyBanner('Права доступа сотрудника обновлены');
  };

  const handleCreateUser = async (payload: {
    fullName: string;
    email: string;
    telegramHandle: string;
    role: UserRole;
    department: string;
    institutionIds: string[];
    password?: string;
  }) => {
    await roomFlowApi.createUser(payload);
    await refresh();
    notifyBanner(`Сотрудник «${payload.fullName}» добавлен`);
  };

  const handleDeleteUser = async (userId: string) => {
    await roomFlowApi.deleteUser(userId);
    await refresh();
    notifyBanner('Профиль сотрудника удалён');
  };

  const handleResetEmpty = async () => {
    await roomFlowApi.resetToEmpty();
    setSelectedRoomId(null);
    await refresh('all');
    notifyBanner('База данных очищена — можно начинать тестирование с нуля');
  };

  const handleConfigureTelegramBot = async (token: string) => {
    const status = await roomFlowApi.configureTelegramBot(token);
    setTelegramStatus(status);
    notifyBanner(`Telegram-бот ${status.botUsername || ''} успешно подключён`);
  };

  const handleDisconnectTelegramBot = async () => {
    const status = await roomFlowApi.disconnectTelegramBot();
    setTelegramStatus(status);
    notifyBanner('Telegram-бот отключён');
  };

  const handleTelegramBindSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBindBusy(true);
    setBindError(null);
    try {
      const tgInitData = getTelegramInitData();
      const session = await roomFlowApi.login(bindEmail, bindPassword, tgInitData);
      const [ws, profiles, tgStatus] = await Promise.all([
        roomFlowApi.getWorkspace(
          session.user.role === 'super_admin' ? 'all' : session.user.institutionIds[0],
        ),
        session.demoSwitchEnabled ? roomFlowApi.listDemoProfiles() : Promise.resolve([]),
        roomFlowApi.getTelegramStatus().catch(() => null),
      ]);
      setSnapshot(ws);
      setSelectedInstitutionId(ws.selectedInstitutionId);
      setDemoProfiles(profiles);
      setTelegramStatus(tgStatus);
      setNeedsTelegramBind(false);
    } catch (err) {
      setBindError(err instanceof Error ? err.message : 'Не удалось выполнить вход');
    } finally {
      setBindBusy(false);
    }
  };

  const selectedRoom = useMemo(() => {
    if (!snapshot || !selectedRoomId) return null;
    return snapshot.rooms.find((r) => r.id === selectedRoomId) || null;
  }, [snapshot, selectedRoomId]);

  const unreadNotificationsCount = useMemo(() => {
    if (!snapshot) return 0;
    return snapshot.notifications.filter((n) => !n.read).length;
  }, [snapshot]);

  const openDefectsCount = useMemo(() => {
    if (!snapshot) return 0;
    return snapshot.defects.filter((d) => d.status !== 'resolved').length;
  }, [snapshot]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EAE7E1] p-6">
        <div className="w-full max-w-md space-y-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-6">
          <div className="font-display text-sm font-bold text-[#1C2026]">
            Загрузка диспетчерской консоли…
          </div>
          <div className="h-2.5 w-full rounded bg-[#E2DFD7]" />
          <div className="h-2.5 w-2/3 rounded bg-[#E2DFD7]" />
        </div>
      </div>
    );
  }

  if (needsTelegramBind) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EAE7E1] p-4">
        <div className="w-full max-w-sm rounded-xl border border-[#D5D0C7] bg-[#F7F6F2] p-6 shadow-sm">
          <div className="font-display text-base font-bold text-[#1C2026]">
            Привязка профиля RoomFlow
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5C626B]">
            Войдите по служебному email и паролю — ваш аккаунт Telegram привяжется автоматически для дальнейшего входа без пароля.
          </p>
          <form onSubmit={handleTelegramBindSubmit} className="mt-4 space-y-3">
            <input
              type="email"
              value={bindEmail}
              onChange={(e) => setBindEmail(e.target.value)}
              placeholder="admin@roomflow.edu"
              className="min-h-[42px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              required
            />
            <input
              type="password"
              value={bindPassword}
              onChange={(e) => setBindPassword(e.target.value)}
              placeholder="Пароль"
              className="min-h-[42px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              required
            />
            {bindError && (
              <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3 py-2 text-xs font-semibold text-[#A82828]">
                {bindError}
              </div>
            )}
            <button
              type="submit"
              disabled={bindBusy}
              className="min-h-[44px] w-full rounded-md bg-[#1F487E] text-sm font-semibold text-white hover:bg-[#193B68] disabled:opacity-50"
            >
              {bindBusy ? 'Вход и привязка…' : 'Войти и привязать Telegram'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (fatalError || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EAE7E1] p-6">
        <div className="max-w-md rounded-lg border border-[#A82828]/40 bg-[#F7F6F2] p-6">
          <h1 className="font-display text-lg font-bold text-[#A82828]">
            Ошибка подключения к серверу
          </h1>
          <p className="mt-2 text-sm text-[#5C626B]">
            {fatalError || 'Не удалось загрузить данные учебного заведения.'}
          </p>
        </div>
      </div>
    );
  }

  const {
    currentUser,
    institutions,
    users,
    rooms,
    keys,
    schedule,
    defects,
    notifications,
    auditLogs,
  } = snapshot;

  const canAddRooms = currentUser.role === 'super_admin' || currentUser.role === 'admin';
  const canOperateKeys = currentUser.role !== 'technician';

  const navTabs: {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string; weight?: 'regular' | 'bold' }>;
    badge?: number;
    badgeClass?: string;
  }[] = [
    { id: 'overview', label: 'Сводка и план этажей', icon: Compass },
    { id: 'keys', label: 'Реестр ключей', icon: Key },
    { id: 'schedule', label: 'Расписание и звонки', icon: CalendarBlank },
    {
      id: 'defects',
      label: 'Заявки АХЧ',
      icon: Wrench,
      badge: openDefectsCount > 0 ? openDefectsCount : undefined,
      badgeClass: 'bg-[#A82828] text-white',
    },
    {
      id: 'notifications',
      label: 'Уведомления',
      icon: Bell,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
      badgeClass: 'bg-[#9A6B21] text-white',
    },
    { id: 'audit', label: 'Журнал аудита', icon: ClipboardText },
    { id: 'access', label: 'Корпуса и доступ', icon: ShieldCheck },
  ];

  const renderPrimaryContextualButton = () => {
    if (surface === 'miniapp') {
      return (
        <button
          type="button"
          onClick={() => setSurface('admin')}
          className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#F4F2ED] transition-colors hover:bg-white/15 whitespace-nowrap shrink-0"
        >
          Диспетчерская панель
        </button>
      );
    }

    if (section === 'defects') {
      return (
        <button
          type="button"
          onClick={() => {
            setDefectModalRoomId(rooms[0]?.id || null);
            setShowDefectCreate(true);
          }}
          className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F487E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#193B68] whitespace-nowrap shrink-0"
        >
          <Plus weight="bold" className="h-3.5 w-3.5" />
          Новая заявка АХЧ
        </button>
      );
    }

    if (section === 'keys' && canOperateKeys) {
      const firstFreeKey = keys.find((k) => k.status === 'available');
      if (firstFreeKey && currentUser.role !== 'teacher') {
        return (
          <button
            type="button"
            onClick={() => setKeyModalState({ mode: 'issue', keyAsset: firstFreeKey })}
            className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F487E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#193B68] whitespace-nowrap shrink-0"
          >
            <Key weight="regular" className="h-3.5 w-3.5" />
            Выдать ключ
          </button>
        );
      }
    }

    if (canAddRooms && section === 'overview') {
      if (institutions.length === 0) {
        return (
          <button
            type="button"
            onClick={() => setSection('access')}
            className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F487E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#193B68] whitespace-nowrap shrink-0"
          >
            <Plus weight="bold" className="h-3.5 w-3.5" />
            Создать корпус
          </button>
        );
      }
      return (
        <button
          type="button"
          onClick={() => setShowRoomCreate(true)}
          className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F487E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#193B68] whitespace-nowrap shrink-0"
        >
          <Plus weight="bold" className="h-3.5 w-3.5" />
          Добавить аудиторию
        </button>
      );
    }

    return null;
  };

  if (isStandaloneTelegram && surface === 'miniapp') {
    return (
      <TelegramMiniAppView
        institutions={institutions}
        selectedInstitutionId={selectedInstitutionId}
        onSelectInstitution={handleSelectInstitution}
        rooms={rooms}
        keys={keys}
        users={users}
        schedule={schedule}
        notifications={notifications}
        currentUser={currentUser}
        onIssueKey={handleIssueKey}
        onTransferKey={handleTransferKey}
        onReturnKey={handleReturnKey}
        onCreateDefect={handleCreateDefect}
        onSwitchToRoleModal={() => setShowAuthModal(true)}
        standaloneTelegram={true}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#EAE7E1] text-[#1C2026]">
      {/* Authoritative Graphite Institutional Header */}
      <header className="bg-[#1E242B] text-[#F4F2ED]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 lg:px-8">
          {/* Institutional Identity */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#C89B4B]/50 bg-[#272F38] text-[#C89B4B]">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 21h18" />
                <path d="M5 21V7l7-4 7 4v14" />
                <path d="M9 21v-6h6v6" />
                <path d="M10 10h4" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-tight text-white">
                  RoomFlow
                </span>
                <span className="hidden rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#C89B4B] sm:inline">
                  АХЧ · ВАХТА
                </span>
              </div>
              <p className="text-[11px] text-[#A4ABB5]">
                Диспетчерская учебной части и аудиторного фонда
              </p>
            </div>
          </div>

          {/* Campus Switcher Bar */}
          <div
            className="order-3 flex w-full items-center gap-1 overflow-x-auto border-t border-white/10 pt-2.5 xl:order-2 xl:w-auto xl:border-t-0 xl:pt-0"
            role="group"
            aria-label="Выбор учебного заведения"
          >
            <Buildings weight="regular" className="mr-1.5 h-4 w-4 shrink-0 text-[#9CA3AF]" />
            {currentUser.role === 'super_admin' && (
              <button
                type="button"
                onClick={() => handleSelectInstitution('all')}
                className={`min-h-[30px] shrink-0 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedInstitutionId === 'all'
                    ? 'bg-[#F7F6F2] font-semibold text-[#1C2026]'
                    : 'text-[#C5CAD3] hover:bg-white/10 hover:text-white'
                }`}
              >
                Все корпуса ({institutions.length})
              </button>
            )}
            {institutions.map((inst) => {
              const active = selectedInstitutionId === inst.id;
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => handleSelectInstitution(inst.id)}
                  className={`min-h-[30px] shrink-0 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#F7F6F2] font-semibold text-[#1C2026]'
                      : 'text-[#C5CAD3] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {inst.shortName}
                </button>
              );
            })}
          </div>

          {/* User Session & Surface Toggle */}
          <div className="order-2 flex items-center gap-2 xl:order-3">
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex min-h-[34px] items-center gap-2 rounded-md border border-white/15 bg-[#272F38] px-2.5 py-1 text-left transition-colors hover:border-white/30"
              title="Сменить учётную запись"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#1F487E] font-mono text-[10px] font-semibold text-white">
                {getInitials(currentUser.fullName)}
              </span>
              <span className="hidden min-w-0 sm:block">
                <span className="block truncate text-xs font-semibold leading-tight text-white">
                  {currentUser.fullName.split(' ').slice(0, 2).join(' ')}
                </span>
                <span className="block truncate text-[10px] text-[#A4ABB5]">
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </span>
              <UserSwitch weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#C89B4B]" />
            </button>

            {renderPrimaryContextualButton()}

            {surface === 'admin' && (
              <button
                type="button"
                onClick={() => setSurface('miniapp')}
                className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#C89B4B]/50 bg-[#272F38] px-3 py-1.5 text-xs font-semibold text-[#F4F2ED] transition-colors hover:border-[#C89B4B] hover:bg-[#2F3843] whitespace-nowrap shrink-0"
              >
                <DeviceMobile weight="regular" className="h-4 w-4 text-[#C89B4B]" />
                <span className="hidden sm:inline">Telegram Mini App</span>
              </button>
            )}
          </div>
        </div>

        {/* Limestone Sub-Navigation Strip */}
        {surface === 'admin' && (
          <div className="border-b border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026]">
            <nav
              className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-4 lg:px-8"
              aria-label="Разделы системы"
            >
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = section === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSection(tab.id)}
                    className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-xs transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#1F487E] font-semibold text-[#1F487E]'
                        : 'border-transparent font-medium text-[#5C626B] hover:text-[#1C2026]'
                    }`}
                  >
                    <Icon weight={active ? 'bold' : 'regular'} className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                    {tab.badge !== undefined && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums ${
                          tab.badgeClass || 'bg-[#1C2026] text-white'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        )}
      </header>

      {bannerMessage && (
        <div className="border-b border-[#1E6B4B]/25 bg-[#EAF4EF] px-4 py-2 text-xs font-medium text-[#1E6B4B] lg:px-8">
          <div className="mx-auto max-w-[1440px]">{bannerMessage}</div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:px-8 lg:py-6">
        {surface === 'miniapp' ? (
          <TelegramMiniAppView
            institutions={institutions}
            selectedInstitutionId={selectedInstitutionId}
            onSelectInstitution={handleSelectInstitution}
            rooms={rooms}
            keys={keys}
            users={users}
            schedule={schedule}
            notifications={notifications}
            currentUser={currentUser}
            onIssueKey={handleIssueKey}
            onTransferKey={handleTransferKey}
            onReturnKey={handleReturnKey}
            onCreateDefect={handleCreateDefect}
            onSwitchToRoleModal={() => setShowAuthModal(true)}
          />
        ) : (
          <>
            {section === 'overview' && (
              <OverviewRoomsView
                institutions={institutions}
                rooms={rooms}
                keys={keys}
                users={users}
                schedule={schedule}
                defects={defects}
                auditLogs={auditLogs}
                currentUser={currentUser}
                selectedRoomId={selectedRoomId}
                onSelectRoom={(room) => setSelectedRoomId(room.id)}
                onOpenKeyAction={(mode, keyAsset) => setKeyModalState({ mode, keyAsset })}
                onSendReminder={handleSendQuickReminder}
                onOpenCreateRoom={() => setShowRoomCreate(true)}
                onOpenAccess={() => setSection('access')}
              />
            )}

            {section === 'keys' && (
              <KeysConsoleView
                institutions={institutions}
                rooms={rooms}
                keys={keys}
                users={users}
                currentUser={currentUser}
                onOpenKeyAction={(mode, keyAsset) => setKeyModalState({ mode, keyAsset })}
                onFlagOverdue={handleFlagOverdue}
                onSendReminder={handleSendQuickReminder}
              />
            )}

            {section === 'schedule' && (
              <ScheduleView
                institutions={institutions}
                selectedInstitutionId={selectedInstitutionId}
                rooms={rooms}
                keys={keys}
                users={users}
                schedule={schedule}
                currentUser={currentUser}
                onCreateSlot={handleCreateScheduleSlot}
                onMoveSlot={handleMoveScheduleSlot}
                onDeleteSlot={handleDeleteScheduleSlot}
                onOpenKeyAction={(mode, keyAsset) => setKeyModalState({ mode, keyAsset })}
                onSendReminder={handleSendQuickReminder}
              />
            )}

            {section === 'defects' && (
              <DefectsView
                institutions={institutions}
                rooms={rooms}
                users={users}
                defects={defects}
                currentUser={currentUser}
                onOpenCreateDefect={() => {
                  setDefectModalRoomId(rooms[0]?.id || null);
                  setShowDefectCreate(true);
                }}
                onUpdateDefect={handleUpdateDefect}
              />
            )}

            {section === 'notifications' && (
              <NotificationsView
                institutions={institutions}
                selectedInstitutionId={selectedInstitutionId}
                rooms={rooms}
                users={users}
                notifications={notifications}
                currentUser={currentUser}
                onMarkRead={handleMarkNotificationRead}
                onMarkAllRead={handleMarkAllRead}
                onCreateReminder={handleCreateReminder}
              />
            )}

            {section === 'audit' && (
              <AuditReportsView
                institutions={institutions}
                users={users}
                keys={keys}
                defects={defects}
                auditLogs={auditLogs}
                onExportCsv={() => roomFlowApi.downloadAuditCsv(selectedInstitutionId)}
              />
            )}

            {section === 'access' && (
              <AccessInstitutionsView
                institutions={institutions}
                users={users}
                currentUser={currentUser}
                onCreateInstitution={handleCreateInstitution}
                onCreateUser={handleCreateUser}
                onDeleteUser={handleDeleteUser}
                onUpdateUserRole={handleUpdateUserRole}
                onResetEmpty={handleResetEmpty}
                telegramStatus={telegramStatus}
                onConfigureTelegramBot={handleConfigureTelegramBot}
                onDisconnectTelegramBot={handleDisconnectTelegramBot}
                onOpenMiniAppSurface={() => setSurface('miniapp')}
              />
            )}
          </>
        )}
      </main>

      {/* Drawers & Modals */}
      {selectedRoom && (
        <RoomDetailDrawer
          room={selectedRoom}
          institution={institutions.find((i) => i.id === selectedRoom.institutionId)}
          keyAsset={keys.find((k) => k.roomId === selectedRoom.id)}
          users={users}
          currentUser={currentUser}
          scheduleSlots={schedule.filter((s) => s.roomId === selectedRoom.id)}
          defects={defects.filter((d) => d.roomId === selectedRoom.id)}
          onClose={() => setSelectedRoomId(null)}
          onOpenKeyAction={(mode, keyAsset) => setKeyModalState({ mode, keyAsset })}
          onOpenDefectModal={(roomId) => {
            setDefectModalRoomId(roomId);
            setShowDefectCreate(true);
          }}
          onUpdateRoom={handleUpdateRoom}
          onSendReminder={handleSendQuickReminder}
        />
      )}

      {keyModalState && (
        <KeyActionModal
          mode={keyModalState.mode}
          keyAsset={keyModalState.keyAsset}
          room={rooms.find((r) => r.id === keyModalState.keyAsset.roomId)}
          users={users}
          currentUser={currentUser}
          onClose={() => setKeyModalState(null)}
          onSubmitIssue={handleIssueKey}
          onSubmitTransfer={handleTransferKey}
          onSubmitReturn={handleReturnKey}
        />
      )}

      {showRoomCreate && (
        <RoomCreateModal
          institutions={institutions}
          selectedInstitutionId={selectedInstitutionId}
          teachers={users.filter(
            (u) => u.role === 'teacher' || u.role === 'admin' || u.role === 'super_admin',
          )}
          onClose={() => setShowRoomCreate(false)}
          onCreate={handleCreateRoom}
          onGoToAccess={() => {
            setShowRoomCreate(false);
            setSection('access');
          }}
        />
      )}

      {showDefectCreate && (
        <DefectCreateModal
          rooms={rooms}
          defaultRoomId={defectModalRoomId || undefined}
          onClose={() => setShowDefectCreate(false)}
          onSubmit={handleCreateDefect}
        />
      )}

      {showAuthModal && (
        <AuthModal
          currentUser={currentUser}
          profiles={demoProfiles}
          demoSwitchEnabled={snapshot.demoSwitchEnabled}
          onClose={() => setShowAuthModal(false)}
          onSwitchProfile={handleSwitchProfile}
          onLogin={handleLogin}
        />
      )}
    </div>
  );
}
