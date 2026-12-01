import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Buildings,
  CalendarBlank,
  ClipboardText,
  Compass,
  DeviceMobile,
  Key,
  List,
  Plus,
  ShieldCheck,
  SquaresFour,
  UserSwitch,
  Wrench,
  X,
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

const SECTION_META: Record<AdminSection, { title: string; subtitle: string; mobileTitle: string }> = {
  overview: {
    title: 'Сводка и план этажей',
    mobileTitle: 'Сводка',
    subtitle: 'Оперативное состояние аудиторного фонда, вахты и звонков',
  },
  keys: {
    title: 'Реестр ключей',
    mobileTitle: 'Ключи',
    subtitle: 'Учёт выдач, передач между сотрудниками и контроль сроков возврата',
  },
  schedule: {
    title: 'Расписание и переносы',
    mobileTitle: 'Расписание',
    subtitle: 'Распределение занятий по аудиториям с быстрым переносом',
  },
  defects: {
    title: 'Заявки в техническую службу',
    mobileTitle: 'Заявки АХЧ',
    subtitle: 'Неисправности оборудования, фотофиксация и контроль устранения',
  },
  notifications: {
    title: 'Уведомления и поручения',
    mobileTitle: 'Уведомления',
    subtitle: 'Оперативные сообщения сотрудникам и оповещения в Telegram',
  },
  audit: {
    title: 'Журнал аудита',
    mobileTitle: 'Аудит',
    subtitle: 'Хронология всех операций по корпусам с выгрузкой в CSV',
  },
  access: {
    title: 'Корпуса, штат и Telegram',
    mobileTitle: 'Корпуса и доступ',
    subtitle: 'Управление учебными корпусами, ролями и Python Telegram-ботом',
  },
};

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-6">
        <div className="w-full max-w-sm space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <div className="font-display text-sm font-bold text-[#0F172A]">
            Загрузка RoomFlow…
          </div>
          <div className="h-2 w-full animate-pulse rounded-full bg-[#E2E8F0]" />
          <div className="h-2 w-2/3 animate-pulse rounded-full bg-[#E2E8F0]" />
        </div>
      </div>
    );
  }

  if (needsTelegramBind) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-4">
        <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
          <div className="font-display text-lg font-bold text-[#0F172A]">
            Привязка профиля RoomFlow
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
            Войдите по служебному email и паролю — ваш аккаунт Telegram привяжется автоматически для дальнейшего входа без пароля.
          </p>
          <form onSubmit={handleTelegramBindSubmit} className="mt-5 space-y-3">
            <input
              type="email"
              value={bindEmail}
              onChange={(e) => setBindEmail(e.target.value)}
              placeholder="admin@roomflow.edu"
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              required
            />
            <input
              type="password"
              value={bindPassword}
              onChange={(e) => setBindPassword(e.target.value)}
              placeholder="Пароль"
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              required
            />
            {bindError && (
              <div className="rounded-xl border border-[#BE123C]/25 bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C]">
                {bindError}
              </div>
            )}
            <button
              type="submit"
              disabled={bindBusy}
              className="min-h-[46px] w-full rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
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
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-6">
        <div className="max-w-md rounded-2xl border border-[#BE123C]/25 bg-white p-6 shadow-sm">
          <h1 className="font-display text-lg font-bold text-[#BE123C]">
            Ошибка подключения к серверу
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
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
    shortLabel: string;
    icon: React.ComponentType<{ className?: string; weight?: 'regular' | 'bold' }>;
    badge?: number;
    badgeTone?: string;
  }[] = [
    { id: 'overview', label: 'Сводка и этажи', shortLabel: 'Сводка', icon: Compass },
    { id: 'keys', label: 'Реестр ключей', shortLabel: 'Ключи', icon: Key },
    { id: 'schedule', label: 'Расписание', shortLabel: 'План', icon: CalendarBlank },
    {
      id: 'defects',
      label: 'Заявки АХЧ',
      shortLabel: 'АХЧ',
      icon: Wrench,
      badge: openDefectsCount > 0 ? openDefectsCount : undefined,
      badgeTone: 'text-[#BE123C] bg-[#FFF1F2]',
    },
    {
      id: 'notifications',
      label: 'Уведомления',
      shortLabel: 'Чаты',
      icon: Bell,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
      badgeTone: 'text-[#B45309] bg-[#FFFBEB]',
    },
    { id: 'audit', label: 'Журнал аудита', shortLabel: 'Аудит', icon: ClipboardText },
    { id: 'access', label: 'Корпуса и доступ', shortLabel: 'Доступ', icon: ShieldCheck },
  ];

  const renderPrimaryContextualButton = (compact = false) => {
    if (surface === 'miniapp') {
      return (
        <button
          type="button"
          onClick={() => setSurface('admin')}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap"
        >
          <SquaresFour weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
          <span>{compact ? 'Консоль' : 'Диспетчерская панель'}</span>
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
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
        >
          <Plus weight="bold" className="h-4 w-4 shrink-0" />
          <span>{compact ? 'Заявка' : 'Новая заявка АХЧ'}</span>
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
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Key weight="regular" className="h-4 w-4 shrink-0" />
            <span>{compact ? 'Выдать' : 'Выдать ключ'}</span>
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
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Plus weight="bold" className="h-4 w-4 shrink-0" />
            <span>{compact ? 'Корпус' : 'Создать корпус'}</span>
          </button>
        );
      }
      return (
        <button
          type="button"
          onClick={() => setShowRoomCreate(true)}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
        >
          <Plus weight="bold" className="h-4 w-4 shrink-0" />
          <span>{compact ? 'Аудитория' : 'Добавить аудиторию'}</span>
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

  const selectSection = (next: AdminSection) => {
    setSurface('admin');
    setSection(next);
    setMobileMenuOpen(false);
  };

  const activeMeta = SECTION_META[section];

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] text-[#0F172A]">
      {/* Desktop Left Sidebar */}
      {surface === 'admin' && (
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[#E2E8F0] bg-white lg:flex">
          <div className="flex h-16 items-center gap-3 border-b border-[#E2E8F0] px-5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white">
              <Buildings weight="bold" className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-base font-extrabold tracking-tight text-[#0F172A]">
                RoomFlow
              </div>
              <div className="truncate text-[11px] font-medium text-[#64748B]">
                Учебная часть · Вахта
              </div>
            </div>
          </div>

          <div className="border-b border-[#E2E8F0] px-4 py-3">
            <label className="mb-1.5 block text-[11px] font-semibold text-[#64748B]">
              Учебный корпус
            </label>
            <select
              value={selectedInstitutionId}
              onChange={(e) => void handleSelectInstitution(e.target.value)}
              className="min-h-[38px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              aria-label="Выбор учебного корпуса"
            >
              {currentUser.role === 'super_admin' && (
                <option value="all">Все корпуса ({institutions.length})</option>
              )}
              {institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.shortName}
                </option>
              ))}
            </select>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Разделы системы">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectSection(tab.id)}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left text-[13px] transition-colors ${
                    active
                      ? 'bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                      : 'font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      weight={active ? 'bold' : 'regular'}
                      className={`h-4.5 w-4.5 shrink-0 ${
                        active ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                      }`}
                    />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {tab.badge !== undefined && (
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums ${
                        tab.badgeTone || 'bg-[#F1F5F9] text-[#0F172A]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-[#E2E8F0] p-3">
            <button
              type="button"
              onClick={() => setSurface('miniapp')}
              className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#CBD5E1] hover:bg-[#F1F5F9]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <DeviceMobile weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                <span className="truncate">Telegram Mini App</span>
              </span>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  telegramStatus?.connected ? 'bg-[#0F766E]' : 'bg-[#CBD5E1]'
                }`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[#F8FAFC]"
              title="Сменить учётную запись"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] font-mono text-xs font-bold text-white">
                {getInitials(currentUser.fullName)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-[#0F172A]">
                  {currentUser.fullName.split(' ').slice(0, 2).join(' ')}
                </span>
                <span className="block truncate text-[11px] text-[#64748B]">
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </span>
              <UserSwitch weight="regular" className="h-4 w-4 shrink-0 text-[#64748B]" />
            </button>
          </div>
        </aside>
      )}

      {/* Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Header */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white/90 px-6 backdrop-blur-md lg:flex lg:px-8">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-[#0F172A]">
              {surface === 'miniapp' ? 'Терминал Telegram Mini App' : activeMeta.title}
            </h1>
            <p className="truncate text-xs text-[#64748B]">
              {surface === 'miniapp'
                ? 'Мобильный интерфейс преподавателя и дежурного персонала'
                : activeMeta.subtitle}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {surface === 'miniapp' && (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                <UserSwitch weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                <span>{currentUser.fullName.split(' ').slice(0, 2).join(' ')}</span>
              </button>
            )}
            {renderPrimaryContextualButton(false)}
          </div>
        </header>

        {/* Mobile Sticky Compact Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white/95 px-3 backdrop-blur-md lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] active:bg-[#F1F5F9]"
              aria-label="Открыть меню навигации"
            >
              <List weight="bold" className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-extrabold leading-tight text-[#0F172A]">
                {surface === 'miniapp' ? 'Mini App' : activeMeta.mobileTitle}
              </div>
              <div className="truncate text-[11px] leading-tight text-[#64748B]">
                {selectedInstitutionId === 'all'
                  ? `Все корпуса (${institutions.length})`
                  : institutions.find((i) => i.id === selectedInstitutionId)?.shortName ||
                    'RoomFlow'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {renderPrimaryContextualButton(true)}
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] font-mono text-xs font-bold text-white"
              aria-label="Сменить профиль"
            >
              {getInitials(currentUser.fullName)}
            </button>
          </div>
        </header>

        {bannerMessage && (
          <div className="border-b border-[#0F766E]/20 bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#0F766E] lg:px-8">
            <div className="mx-auto max-w-[1320px]">{bannerMessage}</div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-3.5 py-4 pb-24 sm:px-6 lg:px-8 lg:py-6 lg:pb-8">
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
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      {surface === 'admin' && (
        <nav
          aria-label="Быстрая навигация"
          className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t border-[#E2E8F0] bg-white/95 pb-safe backdrop-blur-md lg:hidden"
        >
          {(
            [
              { id: 'overview', label: 'Сводка', icon: Compass },
              { id: 'keys', label: 'Ключи', icon: Key },
              { id: 'schedule', label: 'План', icon: CalendarBlank },
              { id: 'defects', label: 'АХЧ', icon: Wrench, badge: openDefectsCount },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                }`}
              >
                <span className="relative inline-flex shrink-0">
                  <Icon weight={active ? 'bold' : 'regular'} className="h-5 w-5 shrink-0" />
                  {'badge' in item && item.badge > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[15px] rounded-full bg-[#BE123C] px-1 text-center font-mono text-[9px] font-bold leading-[15px] text-white tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate text-[10px] font-semibold leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
              section === 'notifications' || section === 'audit' || section === 'access'
                ? 'text-[#1D4ED8]'
                : 'text-[#64748B]'
            }`}
          >
            <span className="relative inline-flex shrink-0">
              <SquaresFour
                weight={
                  section === 'notifications' || section === 'audit' || section === 'access'
                    ? 'bold'
                    : 'regular'
                }
                className="h-5 w-5 shrink-0"
              />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-[#B45309]" />
              )}
            </span>
            <span className="max-w-full truncate text-[10px] font-semibold leading-tight">
              Меню
            </span>
          </button>
        </nav>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#0F172A]/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="flex h-full w-[84%] max-w-xs flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-[#E2E8F0] px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                  <Buildings weight="bold" className="h-4 w-4" />
                </div>
                <span className="font-display text-sm font-extrabold text-[#0F172A]">RoomFlow</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F8FAFC]"
                aria-label="Закрыть меню"
              >
                <X weight="bold" className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[#E2E8F0] p-4">
              <label className="mb-1.5 block text-[11px] font-semibold text-[#64748B]">
                Выбранный корпус
              </label>
              <select
                value={selectedInstitutionId}
                onChange={(e) => void handleSelectInstitution(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                {currentUser.role === 'super_admin' && (
                  <option value="all">Все корпуса ({institutions.length})</option>
                )}
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.shortName}
                  </option>
                ))}
              </select>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = surface === 'admin' && section === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => selectSection(tab.id)}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm transition-colors ${
                      active
                        ? 'bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                        : 'font-medium text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon
                        weight={active ? 'bold' : 'regular'}
                        className={`h-5 w-5 shrink-0 ${active ? 'text-[#1D4ED8]' : 'text-[#64748B]'}`}
                      />
                      <span className="truncate">{tab.label}</span>
                    </span>
                    {tab.badge !== undefined && (
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                          tab.badgeTone || 'bg-[#F1F5F9] text-[#0F172A]'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="my-2 border-t border-[#E2E8F0] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSurface('miniapp');
                    setMobileMenuOpen(false);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF]"
                >
                  <DeviceMobile weight="regular" className="h-5 w-5 shrink-0" />
                  <span>Telegram Mini App</span>
                </button>
              </div>
            </nav>

            <div className="border-t border-[#E2E8F0] p-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowAuthModal(true);
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl bg-[#F8FAFC] px-3 py-2 text-left"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] font-mono text-xs font-bold text-white">
                  {getInitials(currentUser.fullName)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-[#0F172A]">
                    {currentUser.fullName}
                  </span>
                  <span className="block truncate text-[11px] text-[#64748B]">
                    {ROLE_LABELS[currentUser.role]} · Сменить
                  </span>
                </span>
                <UserSwitch weight="regular" className="h-4 w-4 shrink-0 text-[#64748B]" />
              </button>
            </div>
          </div>
        </div>
      )}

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
