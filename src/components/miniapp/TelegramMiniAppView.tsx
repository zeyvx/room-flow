import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUUpLeft,
  ArrowsLeftRight,
  Buildings,
  CalendarCheck,
  Camera,
  CheckCircle,
  Desktop,
  DeviceMobile,
  Key,
  ListBullets,
  MapTrifold,
  UploadSimple,
  WarningOctagon,
  Wrench,
  X,
} from '@phosphor-icons/react';
import { useLiveClock } from '../../hooks/useLiveClock.ts';
import type {
  DefectCategory,
  DefectPriority,
  Institution,
  KeyAsset,
  NotificationItem,
  Room,
  ScheduleSlot,
  UserProfile,
} from '../../types/roomflow.ts';
import {
  KEY_STATUS_LABELS,
  ROLE_LABELS,
  formatCountdownClock,
  getInitials,
  readImageFileAsDataUrl,
} from '../../utils/formatters.ts';

type MiniAppTab = 'rooms' | 'my_keys' | 'schedule' | 'defect';

interface TelegramMiniAppViewProps {
  institutions: Institution[];
  selectedInstitutionId: string;
  onSelectInstitution: (id: string) => void;
  rooms: Room[];
  keys: KeyAsset[];
  users: UserProfile[];
  schedule: ScheduleSlot[];
  notifications: NotificationItem[];
  currentUser: UserProfile;
  onIssueKey: (
    keyId: string,
    holderId: string,
    expectedMinutes: number,
    note?: string,
  ) => Promise<void>;
  onTransferKey: (keyId: string, toUserId: string, note?: string) => Promise<void>;
  onReturnKey: (keyId: string, note?: string) => Promise<void>;
  onCreateDefect: (payload: {
    roomId: string;
    category: DefectCategory;
    priority: DefectPriority;
    description: string;
    photoDataUrl?: string | null;
  }) => Promise<void>;
  onSwitchToRoleModal: () => void;
  standaloneTelegram?: boolean;
}

const DEFECT_CATEGORIES: DefectCategory[] = [
  'Проектор',
  'Компьютер / ПК',
  'Интерактивная доска',
  'Замок / Дверь',
  'Кондиционер',
  'Электропитание',
  'Другое',
];

export const TelegramMiniAppView: React.FC<TelegramMiniAppViewProps> = ({
  institutions,
  selectedInstitutionId,
  onSelectInstitution,
  rooms,
  keys,
  users,
  schedule,
  notifications,
  currentUser,
  onIssueKey,
  onTransferKey,
  onReturnKey,
  onCreateDefect,
  onSwitchToRoleModal,
  standaloneTelegram = false,
}) => {
  const nowMs = useLiveClock(1000);
  const [activeTab, setActiveTab] = useState<MiniAppTab>('rooms');
  const [previewMode, setPreviewMode] = useState<'responsive' | 'mobile390'>('responsive');
  const [roomViewMode, setRoomViewMode] = useState<'map' | 'list'>('map');
  const [selectedFloor, setSelectedFloor] = useState<number | 'all'>('all');

  const [sheetRoom, setSheetRoom] = useState<Room | null>(null);
  const [sheetMode, setSheetMode] = useState<'menu' | 'transfer'>('menu');
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [sheetNote, setSheetNote] = useState('');
  const [sheetBusy, setSheetBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [defectRoomId, setDefectRoomId] = useState(rooms[0]?.id || '');
  const [defectCategory, setDefectCategory] = useState<DefectCategory>('Проектор');
  const [defectPriority, setDefectPriority] = useState<DefectPriority>('high');
  const [defectDesc, setDefectDesc] = useState('');
  const [defectPhoto, setDefectPhoto] = useState<string | null>(null);
  const [defectBusy, setDefectBusy] = useState(false);
  const [defectError, setDefectError] = useState<string | null>(null);

  useEffect(() => {
    const tg = (
      window as unknown as {
        Telegram?: { WebApp?: { ready?: () => void; expand?: () => void } };
      }
    )?.Telegram?.WebApp;
    tg?.ready?.();
    tg?.expand?.();
  }, []);

  useEffect(() => {
    if (!rooms.some((r) => r.id === defectRoomId) && rooms[0]) {
      setDefectRoomId(rooms[0].id);
    }
  }, [rooms, defectRoomId]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const keyByRoomId = useMemo(() => new Map(keys.map((k) => [k.roomId, k])), [keys]);
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [rooms],
  );

  const visibleRooms = useMemo(() => {
    return rooms.filter((r) => selectedFloor === 'all' || r.floor === selectedFloor);
  }, [rooms, selectedFloor]);

  const myKeys = useMemo(
    () => keys.filter((k) => k.holderId === currentUser.id && k.status !== 'available'),
    [keys, currentUser.id],
  );

  const mySchedule = useMemo(() => {
    const own = schedule.filter((s) => s.teacherId === currentUser.id);
    return (own.length > 0 ? own : schedule)
      .slice()
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [schedule, currentUser.id]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const latestAlert = useMemo(
    () => notifications.find((n) => !n.read) || null,
    [notifications],
  );

  const sheetKey = sheetRoom ? keyByRoomId.get(sheetRoom.id) : undefined;
  const sheetHolder = sheetKey?.holderId ? userById.get(sheetKey.holderId) : undefined;

  const transferCandidates = useMemo(() => {
    if (!sheetKey) return [];
    return users.filter(
      (u) =>
        u.active &&
        u.id !== sheetKey.holderId &&
        (u.role === 'super_admin' || u.institutionIds.includes(sheetKey.institutionId)),
    );
  }, [users, sheetKey]);

  const openRoomSheet = (room: Room) => {
    setSheetRoom(room);
    setSheetMode('menu');
    setSheetNote('');
    const firstCandidate = users.find(
      (u) =>
        u.active &&
        u.id !== currentUser.id &&
        (u.role === 'super_admin' || u.institutionIds.includes(room.institutionId)),
    );
    setTransferTargetId(firstCandidate?.id || '');
  };

  const handleQuickTakeKey = async (key: KeyAsset) => {
    setSheetBusy(true);
    try {
      await onIssueKey(key.id, currentUser.id, 90, 'Получено через мобильный терминал');
      showToast(`Ключ ${key.code} закреплён за вами`);
      setSheetRoom(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось получить ключ');
    } finally {
      setSheetBusy(false);
    }
  };

  const handleQuickReturnKey = async (key: KeyAsset) => {
    setSheetBusy(true);
    try {
      await onReturnKey(key.id, sheetNote || 'Сдано через мобильный терминал');
      showToast(`Ключ ${key.code} возвращён на вахту`);
      setSheetRoom(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось оформить возврат');
    } finally {
      setSheetBusy(false);
    }
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetKey || !transferTargetId) return;
    setSheetBusy(true);
    try {
      await onTransferKey(
        sheetKey.id,
        transferTargetId,
        sheetNote || 'Передача между сотрудниками',
      );
      const recipient = userById.get(transferTargetId);
      showToast(`Ключ ${sheetKey.code} передан: ${recipient?.fullName || ''}`);
      setSheetRoom(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось передать ключ');
    } finally {
      setSheetBusy(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDefectError(null);
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setDefectPhoto(dataUrl);
    } catch (err) {
      setDefectError(err instanceof Error ? err.message : 'Ошибка загрузки изображения');
    }
  };

  const handleDefectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defectRoomId || defectDesc.trim().length < 5) {
      setDefectError('Выберите аудиторию и опишите неисправность (от 5 символов)');
      return;
    }
    setDefectBusy(true);
    setDefectError(null);
    try {
      await onCreateDefect({
        roomId: defectRoomId,
        category: defectCategory,
        priority: defectPriority,
        description: defectDesc,
        photoDataUrl: defectPhoto,
      });
      setDefectDesc('');
      setDefectPhoto(null);
      showToast('Заявка в АХЧ зарегистрирована');
      setActiveTab('rooms');
    } catch (err) {
      setDefectError(err instanceof Error ? err.message : 'Ошибка отправки заявки');
    } finally {
      setDefectBusy(false);
    }
  };

  const isPhoneFrame = !standaloneTelegram && previewMode === 'mobile390';

  return (
    <div className={standaloneTelegram ? 'min-h-screen bg-[#EAE7E1]' : 'space-y-4'}>
      {!standaloneTelegram && (
        <div className="hidden items-center justify-between gap-4 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-4 py-3 md:flex">
          <div className="flex items-center gap-3 text-xs text-[#5C626B]">
            <span className="font-display font-bold text-[#1C2026]">
              Мобильный терминал сотрудника (Telegram Mini App)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Профиль: <strong className="font-semibold text-[#1F487E]">{currentUser.fullName}</strong>{' '}
              ({ROLE_LABELS[currentUser.role]})
            </span>
            <button
              type="button"
              onClick={onSwitchToRoleModal}
              className="font-semibold text-[#1F487E] hover:underline whitespace-nowrap"
            >
              Сменить профиль
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-[#D5D0C7] bg-[#EFECE6] p-0.5">
            <button
              type="button"
              onClick={() => setPreviewMode('responsive')}
              className={`flex min-h-[30px] items-center gap-1.5 rounded px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                previewMode === 'responsive'
                  ? 'bg-[#1E242B] text-white'
                  : 'text-[#5C626B] hover:text-[#1C2026]'
              }`}
            >
              <Desktop weight="regular" className="h-3.5 w-3.5" />
              Полная ширина
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('mobile390')}
              className={`flex min-h-[30px] items-center gap-1.5 rounded px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                previewMode === 'mobile390'
                  ? 'bg-[#1E242B] text-white'
                  : 'text-[#5C626B] hover:text-[#1C2026]'
              }`}
            >
              <DeviceMobile weight="regular" className="h-3.5 w-3.5" />
              Мобильный (390px)
            </button>
          </div>
        </div>
      )}

      <div
        className={`relative mx-auto flex flex-col overflow-hidden bg-[#EAE7E1] ${
          standaloneTelegram
            ? 'min-h-screen w-full'
            : isPhoneFrame
              ? 'h-[760px] max-w-[390px] rounded-xl border border-[#D5D0C7] shadow-sm'
              : 'min-h-[680px] w-full rounded-xl border border-[#D5D0C7] shadow-sm'
        }`}
      >
        <div className="flex h-[58px] shrink-0 items-center justify-between gap-3 border-b border-[#2D343E] bg-[#1E242B] px-4 text-[#F4F2ED]">
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-bold leading-tight text-white">
              RoomFlow · Терминал
            </div>
            <div className="truncate text-[11px] text-[#A4ABB5]">
              <span className="font-mono font-semibold text-[#C89B4B]">{currentUser.telegramHandle}</span>{' '}
              · {ROLE_LABELS[currentUser.role]}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {institutions.length > 1 && (
              <select
                value={selectedInstitutionId}
                onChange={(e) => onSelectInstitution(e.target.value)}
                className="max-w-[140px] rounded border border-white/15 bg-[#28303A] px-2.5 py-1 text-xs font-medium text-white focus:border-[#C89B4B] focus:outline-none"
                aria-label="Учебный корпус"
              >
                {currentUser.role === 'super_admin' && <option value="all">Все корпуса</option>}
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.shortName}
                  </option>
                ))}
              </select>
            )}
            {unreadCount > 0 && (
              <span className="rounded bg-[#C89B4B] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1E242B] tabular-nums whitespace-nowrap">
                {unreadCount}
              </span>
            )}
          </div>
        </div>

        {latestAlert && (
          <div className="border-b border-[#D5D0C7] bg-[#F8F1E1] px-4 py-2 text-xs text-[#9A6B21]">
            <span className="font-semibold">{latestAlert.title}: </span>
            <span>{latestAlert.message}</span>
          </div>
        )}

        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mx-4 mt-3 rounded-md border border-[#1E6B4B]/40 bg-[#EAF4EF] px-3.5 py-2.5 text-xs font-semibold text-[#1E6B4B]"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex-1 overflow-y-auto p-4 pb-24">
          {activeTab === 'rooms' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedFloor('all')}
                    className={`min-h-[38px] shrink-0 rounded-md border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      selectedFloor === 'all'
                        ? 'border-[#1E242B] bg-[#1E242B] text-white'
                        : 'border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026] hover:bg-[#EFECE6]'
                    }`}
                  >
                    Все этажи
                  </button>
                  {floors.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => setSelectedFloor(fl)}
                      className={`min-h-[38px] shrink-0 rounded-md border px-3 font-mono text-xs font-semibold transition-colors tabular-nums whitespace-nowrap ${
                        selectedFloor === fl
                          ? 'border-[#1E242B] bg-[#1E242B] text-white'
                          : 'border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026] hover:bg-[#EFECE6]'
                      }`}
                    >
                      {fl} эт.
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 rounded-md border border-[#D5D0C7] bg-[#EFECE6] p-0.5">
                  <button
                    type="button"
                    onClick={() => setRoomViewMode('map')}
                    className={`flex min-h-[32px] items-center gap-1.5 rounded px-2.5 text-xs font-semibold whitespace-nowrap ${
                      roomViewMode === 'map'
                        ? 'bg-[#1E242B] text-white'
                        : 'text-[#5C626B] hover:text-[#1C2026]'
                    }`}
                  >
                    <MapTrifold weight="regular" className="h-3.5 w-3.5" />
                    Схема
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomViewMode('list')}
                    className={`flex min-h-[32px] items-center gap-1.5 rounded px-2.5 text-xs font-semibold whitespace-nowrap ${
                      roomViewMode === 'list'
                        ? 'bg-[#1E242B] text-white'
                        : 'text-[#5C626B] hover:text-[#1C2026]'
                    }`}
                  >
                    <ListBullets weight="regular" className="h-3.5 w-3.5" />
                    Реестр
                  </button>
                </div>
              </div>

              {visibleRooms.length === 0 ? (
                <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-6 py-10 text-center">
                  <p className="text-sm font-semibold text-[#1C2026]">
                    {rooms.length === 0 ? 'Аудитории ещё не добавлены' : 'На выбранном этаже аудиторий нет'}
                  </p>
                  <p className="mx-auto mt-1.5 max-w-sm text-xs text-[#5C626B]">
                    {rooms.length === 0
                      ? 'Создайте учебный корпус и аудитории в панели администратора, чтобы тестировать выдачу и передачу ключей.'
                      : 'Выберите «Все этажи» для просмотра доступных помещений.'}
                  </p>
                </div>
              ) : roomViewMode === 'map' ? (
                <div className="blueprint-stone rounded-lg border border-[#D5D0C7] p-3.5">
                  <div className="mb-2.5 flex items-center justify-between text-[11px] font-medium text-[#5C626B]">
                    <span>Выберите аудиторию для операции</span>
                    <span className="font-mono font-semibold text-[#1F487E] tabular-nums">
                      {visibleRooms.length} ауд.
                    </span>
                  </div>
                  <div
                    className={`grid gap-2.5 ${
                      isPhoneFrame ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                    }`}
                  >
                    {visibleRooms.map((room) => {
                      const key = keyByRoomId.get(room.id);
                      const holder = key?.holderId ? userById.get(key.holderId) : undefined;
                      const isMaint = room.status === 'maintenance';
                      const isOverdue = key?.status === 'overdue';
                      const isFree = !isMaint && key?.status === 'available';
                      const isMine = key?.holderId === currentUser.id;
                      const countdown = key?.expectedReturnAt
                        ? formatCountdownClock(key.expectedReturnAt, nowMs)
                        : null;

                      const topStripe = isMine
                        ? 'border-t-[3px] border-t-[#1F487E] bg-[#E9EFF7]'
                        : isMaint || isOverdue
                          ? 'border-t-[3px] border-t-[#A82828] bg-[#F9EAEA]'
                          : isFree
                            ? 'border-t-[3px] border-t-[#1E6B4B] bg-[#F7F6F2]'
                            : 'border-t-[3px] border-t-[#9A6B21] bg-[#F8F1E1]';

                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => openRoomSheet(room)}
                          className={`flex min-h-[100px] flex-col justify-between rounded-md border border-[#D5D0C7] p-3 text-left transition-colors hover:border-[#1F487E] ${topStripe}`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className="font-display text-base font-bold text-[#1C2026] tabular-nums">
                              {room.number}
                            </span>
                            {holder ? (
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded font-mono text-[10px] font-semibold text-white ${
                                  isMine ? 'bg-[#1F487E]' : 'bg-[#1E242B]'
                                }`}
                              >
                                {getInitials(holder.fullName)}
                              </span>
                            ) : isFree ? (
                              <CheckCircle weight="regular" className="h-4 w-4 text-[#1E6B4B]" />
                            ) : (
                              <Wrench weight="regular" className="h-4 w-4 text-[#A82828]" />
                            )}
                          </div>

                          <div className="mt-1.5 truncate text-[11px] font-medium text-[#1C2026]">
                            {room.name}
                          </div>

                          <div className="mt-2 flex w-full items-center justify-between font-mono text-[10px] font-semibold tabular-nums">
                            <span
                              className={
                                isMine
                                  ? 'text-[#1F487E]'
                                  : isMaint || isOverdue
                                    ? 'text-[#A82828]'
                                    : isFree
                                      ? 'text-[#1E6B4B]'
                                      : 'text-[#9A6B21]'
                              }
                            >
                              {isMine
                                ? 'У вас'
                                : isMaint
                                  ? 'Обслуживание'
                                  : isFree
                                    ? 'Свободна'
                                    : countdown
                                      ? countdown.text
                                      : 'Занята'}
                            </span>
                            <span className="text-[#8B857A]">{key?.code}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div
                  className={`grid gap-2.5 ${
                    isPhoneFrame ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {visibleRooms.map((room) => {
                    const key = keyByRoomId.get(room.id);
                    const holder = key?.holderId ? userById.get(key.holderId) : undefined;
                    const isMaint = room.status === 'maintenance';
                    const isOverdue = key?.status === 'overdue';
                    const isFree = !isMaint && key?.status === 'available';
                    const isMine = key?.holderId === currentUser.id;

                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => openRoomSheet(room)}
                        className={`flex min-h-[76px] w-full flex-col justify-between rounded-lg border border-[#D5D0C7] p-3.5 text-left transition-colors hover:border-[#1F487E] ${
                          isMine
                            ? 'bg-[#E9EFF7]'
                            : isOverdue
                              ? 'bg-[#F9EAEA]'
                              : 'bg-[#F7F6F2]'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              <span className="font-display text-base font-bold text-[#1F487E] tabular-nums">
                                {room.number}
                              </span>
                              <span className="truncate text-sm font-semibold text-[#1C2026]">
                                {room.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-[#5C626B]">
                              {room.floor} этаж · {room.type}
                            </div>
                          </div>
                          {key && (
                            <span className="shrink-0 font-mono text-xs font-semibold text-[#5C626B]">
                              {key.code}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex w-full items-center justify-between gap-2 border-t border-[#D5D0C7] pt-2.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            {isMaint ? (
                              <>
                                <Wrench weight="regular" className="h-3.5 w-3.5 text-[#A82828]" />
                                <span className="text-[#A82828]">На обслуживании</span>
                              </>
                            ) : isOverdue ? (
                              <>
                                <WarningOctagon weight="regular" className="h-3.5 w-3.5 text-[#A82828]" />
                                <span className="text-[#A82828]">Просрочен</span>
                              </>
                            ) : isFree ? (
                              <>
                                <CheckCircle weight="regular" className="h-3.5 w-3.5 text-[#1E6B4B]" />
                                <span className="text-[#1E6B4B]">Свободна</span>
                              </>
                            ) : (
                              <>
                                <Key weight="regular" className="h-3.5 w-3.5 text-[#9A6B21]" />
                                <span className={isMine ? 'text-[#1F487E]' : 'text-[#9A6B21]'}>
                                  {isMine ? 'У вас на руках' : 'Занята'}
                                </span>
                              </>
                            )}
                          </span>
                          <span className="truncate text-[#5C626B]">
                            {holder ? holder.fullName.split(' ')[0] : 'На вахте'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'my_keys' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-4">
                <div>
                  <div className="text-xs font-medium text-[#5C626B]">Ключей на руках</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[#1C2026] tabular-nums">
                    {myKeys.length}
                  </div>
                </div>
                <Key weight="regular" className="h-6 w-6 text-[#1F487E]" />
              </div>

              {myKeys.length === 0 ? (
                <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-6 text-center">
                  <p className="text-sm text-[#5C626B]">
                    У вас нет активных ключей — все комплекты находятся на вахте.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rooms')}
                    className="mt-4 min-h-[44px] rounded-md bg-[#1F487E] px-5 text-xs font-semibold text-white hover:bg-[#193B68]"
                  >
                    Открыть схему аудиторий
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myKeys.map((key) => {
                    const room = roomById.get(key.roomId);
                    const countdown = formatCountdownClock(key.expectedReturnAt, nowMs);
                    const prevHolder = key.previousHolderId
                      ? userById.get(key.previousHolderId)
                      : undefined;

                    return (
                      <div
                        key={key.id}
                        className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-4 text-[#1C2026]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono text-xs font-semibold text-[#1F487E]">
                              {key.code} · {KEY_STATUS_LABELS[key.status]}
                            </div>
                            <h4 className="mt-1 font-display text-base font-bold text-[#1C2026]">
                              Ауд. {room?.number} — {room?.name}
                            </h4>
                            {prevHolder && (
                              <div className="mt-1 text-xs text-[#5C626B]">
                                Передал: {prevHolder.fullName}
                              </div>
                            )}
                          </div>

                          <div className="text-right">
                            <div className="text-[10px] font-medium text-[#5C626B]">
                              {countdown.isOverdue ? 'Просрочка' : 'До возврата'}
                            </div>
                            <div
                              className={`font-mono text-base font-bold tabular-nums ${
                                countdown.isOverdue ? 'text-[#A82828]' : 'text-[#1F487E]'
                              }`}
                            >
                              {countdown.text}
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (room) {
                                openRoomSheet(room);
                                setSheetMode('transfer');
                              }
                            }}
                            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-3 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                          >
                            <ArrowsLeftRight weight="regular" className="h-4 w-4 text-[#1F487E]" />
                            Передать
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickReturnKey(key)}
                            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#1E6B4B] px-3 text-xs font-semibold text-white hover:bg-[#18573D]"
                          >
                            <ArrowUUpLeft weight="regular" className="h-4 w-4" />
                            Сдать ключ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'schedule' && (
            <div className="divide-y divide-[#D5D0C7] overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
              {mySchedule.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-[#5C626B]">
                  Расписание занятий пока пусто.
                </div>
              ) : (
                mySchedule.map((slot) => {
                  const room = roomById.get(slot.roomId);
                  const key = keyByRoomId.get(slot.roomId);
                  const teacher = userById.get(slot.teacherId);
                  const canTake =
                    key?.status === 'available' &&
                    room?.status === 'active' &&
                    currentUser.role !== 'technician';

                  return (
                    <div key={slot.id} className="p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-[#1F487E] tabular-nums">
                          {slot.startTime}–{slot.endTime}
                        </span>
                        <span
                          className={`font-semibold ${
                            slot.slotState === 'active' ? 'text-[#1E6B4B]' : 'text-[#5C626B]'
                          }`}
                        >
                          {slot.slotState === 'active'
                            ? 'Идёт сейчас'
                            : slot.slotState === 'completed'
                              ? 'Завершено'
                              : 'По плану'}
                        </span>
                      </div>
                      <div className="mt-1.5 font-display text-sm font-bold text-[#1C2026]">
                        Ауд. {room?.number} · {slot.subject}
                      </div>
                      <div className="mt-1 text-xs text-[#5C626B]">
                        Группа {slot.groupName} · {teacher?.fullName}
                      </div>
                      {canTake && key && (
                        <button
                          type="button"
                          onClick={() => handleQuickTakeKey(key)}
                          className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#1F487E] px-4 text-xs font-semibold text-white hover:bg-[#193B68]"
                        >
                          <Key weight="regular" className="h-4 w-4" />
                          Получить ключ {key.code}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'defect' && (
            <form
              onSubmit={handleDefectSubmit}
              className="mx-auto max-w-xl space-y-4 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-4"
            >
              <h3 className="font-display text-base font-bold text-[#1C2026]">
                Регистрация заявки в АХЧ
              </h3>

              {rooms.length === 0 && (
                <div className="rounded-md border border-[#9A6B21]/35 bg-[#F8F1E1] p-3 text-xs text-[#9A6B21]">
                  Нет зарегистрированных аудиторий. Добавьте аудиторию в панели администратора.
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Аудитория</label>
                <select
                  value={defectRoomId}
                  onChange={(e) => setDefectRoomId(e.target.value)}
                  disabled={rooms.length === 0}
                  className="min-h-[44px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none disabled:opacity-60"
                  required
                >
                  {rooms.length === 0 ? (
                    <option value="">Нет аудиторий</option>
                  ) : (
                    rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        Ауд. {r.number} — {r.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Категория неисправности
                </label>
                <div className="flex flex-wrap gap-2">
                  {DEFECT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDefectCategory(cat)}
                      className={`min-h-[44px] rounded-md border px-3 text-xs font-semibold transition-colors ${
                        defectCategory === cat
                          ? 'border-[#1F487E] bg-[#1F487E] text-white'
                          : 'border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#1C2026] hover:border-[#B8B2A6]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Приоритет</label>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'low', label: 'Низкий' },
                      { id: 'medium', label: 'Средний' },
                      { id: 'high', label: 'Высокий' },
                      { id: 'critical', label: 'Критический' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setDefectPriority(p.id)}
                      className={`min-h-[44px] rounded-md border text-xs font-semibold transition-colors ${
                        defectPriority === p.id
                          ? 'border-[#1F487E] bg-[#1F487E] text-white'
                          : 'border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#1C2026] hover:border-[#B8B2A6]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Фотофиксация
                </label>
                {defectPhoto ? (
                  <div className="relative overflow-hidden rounded-md border border-[#D5D0C7]">
                    <img
                      src={defectPhoto}
                      alt="Предпросмотр неисправности"
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setDefectPhoto(null)}
                      className="absolute top-2 right-2 min-h-[36px] rounded border border-[#D5D0C7] bg-[#F7F6F2] px-3 text-xs font-semibold text-[#1C2026]"
                    >
                      Удалить фото
                    </button>
                  </div>
                ) : (
                  <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[#B8B2A6] bg-[#EAE7E1]/50 p-4 text-center hover:border-[#1F487E]">
                    <div className="flex items-center gap-2 text-[#1F487E]">
                      <Camera weight="regular" className="h-5 w-5" />
                      <UploadSimple weight="regular" className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-semibold text-[#1C2026]">
                      Сделать снимок или прикрепить файл
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Описание неисправности
                </label>
                <textarea
                  rows={3}
                  value={defectDesc}
                  onChange={(e) => setDefectDesc(e.target.value)}
                  placeholder="Укажите суть проблемы и влияние на проведение занятий..."
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 p-3 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  required
                  minLength={5}
                />
              </div>

              {defectError && (
                <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] p-3 text-xs font-semibold text-[#A82828]">
                  {defectError}
                </div>
              )}

              <button
                type="submit"
                disabled={defectBusy || rooms.length === 0 || !defectRoomId}
                className="min-h-[48px] w-full rounded-md bg-[#1F487E] text-sm font-semibold text-white hover:bg-[#193B68] disabled:opacity-50"
              >
                {defectBusy ? 'Отправка...' : 'Направить заявку в АХЧ'}
              </button>
            </form>
          )}
        </div>

        <nav
          aria-label="Навигация терминала"
          className="absolute inset-x-0 bottom-0 z-20 grid h-16 grid-cols-4 border-t border-[#D5D0C7] bg-[#F7F6F2]/95 backdrop-blur-md"
        >
          {(
            [
              { id: 'rooms', label: 'Аудитории', icon: Buildings },
              {
                id: 'my_keys',
                label: myKeys.length > 0 ? `На руках (${myKeys.length})` : 'Мои ключи',
                icon: Key,
              },
              { id: 'schedule', label: 'Расписание', icon: CalendarCheck },
              { id: 'defect', label: 'Заявка АХЧ', icon: Wrench },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#1F487E]' : 'text-[#5C626B] hover:text-[#1C2026]'
                }`}
              >
                <Icon weight={active ? 'bold' : 'regular'} className="h-5 w-5" />
                <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <AnimatePresence>
          {sheetRoom && sheetKey && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-end bg-[#1E242B]/55"
              onClick={() => setSheetRoom(null)}
            >
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                className="w-full rounded-t-xl border-t border-[#D5D0C7] bg-[#F7F6F2] p-5 text-[#1C2026] shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D5D0C7]" />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#1F487E]">{sheetKey.code}</div>
                    <h4 className="font-display text-base font-bold text-[#1C2026]">
                      Аудитория {sheetRoom.number} — {sheetRoom.name}
                    </h4>
                    <div className="mt-1 text-xs text-[#5C626B]">
                      {sheetHolder
                        ? `Держатель: ${sheetHolder.fullName}`
                        : 'Находится на вахте корпуса'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetRoom(null)}
                    className="flex h-9 w-9 items-center justify-center rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#1C2026] hover:bg-[#EAE7E1]"
                    aria-label="Закрыть"
                  >
                    <X weight="regular" className="h-4 w-4" />
                  </button>
                </div>

                {sheetMode === 'menu' ? (
                  <div className="mt-5 space-y-2.5">
                    {sheetKey.status === 'available' &&
                      sheetRoom.status === 'active' &&
                      currentUser.role !== 'technician' && (
                        <button
                          type="button"
                          disabled={sheetBusy}
                          onClick={() => handleQuickTakeKey(sheetKey)}
                          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#1F487E] text-sm font-semibold text-white hover:bg-[#193B68]"
                        >
                          <Key weight="regular" className="h-4 w-4" />
                          Получить ключ
                        </button>
                      )}

                    {sheetKey.status !== 'available' &&
                      (sheetKey.holderId === currentUser.id ||
                        currentUser.role === 'admin' ||
                        currentUser.role === 'super_admin') && (
                        <>
                          <button
                            type="button"
                            disabled={sheetBusy}
                            onClick={() => setSheetMode('transfer')}
                            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md border border-[#B8B2A6] bg-[#F7F6F2] text-sm font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                          >
                            <ArrowsLeftRight weight="regular" className="h-4 w-4 text-[#1F487E]" />
                            Передать коллеге
                          </button>
                          <button
                            type="button"
                            disabled={sheetBusy}
                            onClick={() => handleQuickReturnKey(sheetKey)}
                            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#1E6B4B] text-sm font-semibold text-white hover:bg-[#18573D]"
                          >
                            <ArrowUUpLeft weight="regular" className="h-4 w-4" />
                            Сдать ключ на вахту
                          </button>
                        </>
                      )}

                    <button
                      type="button"
                      onClick={() => {
                        setDefectRoomId(sheetRoom.id);
                        setSheetRoom(null);
                        setActiveTab('defect');
                      }}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[#D5D0C7] bg-[#EFECE6] text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                    >
                      <Camera weight="regular" className="h-4 w-4 text-[#1F487E]" />
                      Оформить заявку в АХЧ
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleConfirmTransfer} className="mt-5 space-y-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                        Получатель ключа
                      </label>
                      <select
                        value={transferTargetId}
                        onChange={(e) => setTransferTargetId(e.target.value)}
                        className="min-h-[44px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                        required
                      >
                        {transferCandidates.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName} ({u.telegramHandle})
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={sheetNote}
                      onChange={(e) => setSheetNote(e.target.value)}
                      placeholder="Примечание для журнала (необязательно)"
                      className="min-h-[44px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSheetMode('menu')}
                        className="min-h-[44px] rounded-md border border-[#B8B2A6] bg-[#F7F6F2] text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                      >
                        Назад
                      </button>
                      <button
                        type="submit"
                        disabled={sheetBusy}
                        className="min-h-[44px] rounded-md bg-[#1F487E] text-xs font-semibold text-white hover:bg-[#193B68] disabled:opacity-50"
                      >
                        {sheetBusy ? 'Передача...' : 'Передать ключ'}
                      </button>
                    </div>
                  </form>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
