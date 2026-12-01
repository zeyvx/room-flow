import { useEffect, useMemo, useState, html } from '/vendor/react-runtime.js';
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
} from '../Icons.js';
import { useLiveClock } from '../../hooks/useLiveClock.js';
import {
  KEY_STATUS_LABELS,
  ROLE_LABELS,
  formatCountdownClock,
  getInitials,
  readImageFileAsDataUrl,
} from '../../utils/formatters.js';

const DEFECT_CATEGORIES = [
  'Проектор',
  'Компьютер / ПК',
  'Интерактивная доска',
  'Замок / Дверь',
  'Кондиционер',
  'Электропитание',
  'Другое',
];

export const TelegramMiniAppView = ({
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
  const [activeTab, setActiveTab] = useState('rooms');
  const [previewMode, setPreviewMode] = useState('responsive');
  const [roomViewMode, setRoomViewMode] = useState('map');
  const [selectedFloor, setSelectedFloor] = useState('all');

  const [sheetRoom, setSheetRoom] = useState(null);
  const [sheetMode, setSheetMode] = useState('menu');
  const [transferTargetId, setTransferTargetId] = useState('');
  const [sheetNote, setSheetNote] = useState('');
  const [sheetBusy, setSheetBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const [defectRoomId, setDefectRoomId] = useState(rooms[0]?.id || '');
  const [defectCategory, setDefectCategory] = useState('Проектор');
  const [defectPriority, setDefectPriority] = useState('high');
  const [defectDesc, setDefectDesc] = useState('');
  const [defectPhoto, setDefectPhoto] = useState(null);
  const [defectBusy, setDefectBusy] = useState(false);
  const [defectError, setDefectError] = useState(null);

  useEffect(() => {
    const tg = window?.Telegram?.WebApp;
    tg?.ready?.();
    tg?.expand?.();
  }, []);

  useEffect(() => {
    if (!rooms.some((r) => r.id === defectRoomId) && rooms[0]) {
      setDefectRoomId(rooms[0].id);
    }
  }, [rooms, defectRoomId]);

  const showToast = (msg) => {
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

  const openRoomSheet = (room) => {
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

  const handleQuickTakeKey = async (key) => {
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

  const handleQuickReturnKey = async (key) => {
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

  const handleConfirmTransfer = async (e) => {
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

  const handlePhotoUpload = async (e) => {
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

  const handleDefectSubmit = async (e) => {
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

  return html`
    <div className=${standaloneTelegram ? 'min-h-screen bg-[#F4F6F9]' : 'space-y-4'}>
      ${!standaloneTelegram &&
      html`
        <div className="hidden items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:flex">
          <div className="flex items-center gap-3 text-xs text-[#64748B]">
            <span className="font-display font-bold text-[#0F172A]">
              Telegram Mini App · Мобильный терминал
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Профиль:${' '}
              <strong className="font-semibold text-[#1D4ED8]">${currentUser.fullName}</strong> (${
                ROLE_LABELS[currentUser.role]
              })
            </span>
            <button
              type="button"
              onClick=${onSwitchToRoleModal}
              className="font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
            >
              Сменить профиль
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
            <button
              type="button"
              onClick=${() => setPreviewMode('responsive')}
              className=${`flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                previewMode === 'responsive'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <${Desktop} weight="regular" className="h-3.5 w-3.5 shrink-0" />
              <span>Полная ширина</span>
            </button>
            <button
              type="button"
              onClick=${() => setPreviewMode('mobile390')}
              className=${`flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                previewMode === 'mobile390'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <${DeviceMobile} weight="regular" className="h-3.5 w-3.5 shrink-0" />
              <span>Смартфон (390px)</span>
            </button>
          </div>
        </div>
      `}

      <div
        className=${`relative mx-auto flex flex-col overflow-hidden bg-[#F4F6F9] ${
          standaloneTelegram
            ? 'min-h-[100dvh] w-full'
            : isPhoneFrame
              ? 'h-[760px] max-w-[390px] rounded-3xl border border-[#E2E8F0] shadow-lg'
              : 'min-h-[680px] w-full rounded-2xl border border-[#E2E8F0] shadow-sm'
        }`}
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-2.5 border-b border-[#E2E8F0] bg-white px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
              <${Key} weight="bold" className="h-4 w-4 shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold leading-tight text-[#0F172A]">
                RoomFlow
              </div>
              <div className="truncate text-[11px] text-[#64748B]">
                <span className="font-mono font-semibold text-[#1D4ED8]">
                  ${currentUser.telegramHandle}
                </span>${' '}
                · ${ROLE_LABELS[currentUser.role]}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            ${institutions.length > 1 &&
            html`
              <select
                value=${selectedInstitutionId}
                onChange=${(e) => onSelectInstitution(e.target.value)}
                className="max-w-[130px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                aria-label="Учебный корпус"
              >
                ${currentUser.role === 'super_admin' &&
                html`<option value="all">Все корпуса</option>`}
                ${institutions.map(
                  (i) => html`
                    <option key=${i.id} value=${i.id}>
                      ${i.shortName}
                    </option>
                  `,
                )}
              </select>
            `}
            ${unreadCount > 0 &&
            html`
              <span className="flex h-7 min-w-[28px] items-center justify-center rounded-xl bg-[#FFFBEB] px-2 font-mono text-xs font-bold text-[#B45309] tabular-nums">
                ${unreadCount}
              </span>
            `}
          </div>
        </header>

        ${latestAlert &&
        html`
          <div className="border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs text-[#B45309]">
            <span className="font-semibold">${latestAlert.title}: </span>
            <span>${latestAlert.message}</span>
          </div>
        `}

        ${toast &&
        html`
          <div className="rf-toast-in mx-4 mt-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#065F46]">
            ${toast}
          </div>
        `}

        <div className="flex-1 overflow-y-auto p-3.5 pb-24 sm:p-4 sm:pb-24">
          ${activeTab === 'rooms' &&
          html`
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick=${() => setSelectedFloor('all')}
                    className=${`min-h-[38px] shrink-0 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      selectedFloor === 'all'
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    Все этажи
                  </button>
                  ${floors.map(
                    (fl) => html`
                      <button
                        key=${fl}
                        type="button"
                        onClick=${() => setSelectedFloor(fl)}
                        className=${`min-h-[38px] shrink-0 rounded-xl border px-3 font-mono text-xs font-semibold transition-colors tabular-nums whitespace-nowrap ${
                          selectedFloor === fl
                            ? 'border-[#0F172A] bg-[#0F172A] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        ${fl} эт.
                      </button>
                    `,
                  )}
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1">
                  <button
                    type="button"
                    onClick=${() => setRoomViewMode('map')}
                    className=${`flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap ${
                      roomViewMode === 'map'
                        ? 'bg-[#0F172A] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <${MapTrifold} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                    <span>Схема</span>
                  </button>
                  <button
                    type="button"
                    onClick=${() => setRoomViewMode('list')}
                    className=${`flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap ${
                      roomViewMode === 'list'
                        ? 'bg-[#0F172A] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <${ListBullets} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                    <span>Список</span>
                  </button>
                </div>
              </div>

              ${visibleRooms.length === 0
                ? html`
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-10 text-center">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        ${rooms.length === 0
                          ? 'Аудитории ещё не добавлены'
                          : 'На выбранном этаже аудиторий нет'}
                      </p>
                      <p className="mx-auto mt-1.5 max-w-sm text-xs text-[#64748B]">
                        ${rooms.length === 0
                          ? 'Создайте учебный корпус и аудитории в панели администратора, чтобы тестировать выдачу и передачу ключей.'
                          : 'Выберите «Все этажи» для просмотра доступных помещений.'}
                      </p>
                    </div>
                  `
                : roomViewMode === 'map'
                  ? html`
                      <div className="blueprint-grid rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <div className="mb-3 flex items-center justify-between text-[11px] font-medium text-[#64748B]">
                          <span>Нажмите на аудиторию для операции</span>
                          <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                            ${visibleRooms.length} ауд.
                          </span>
                        </div>
                        <div
                          className=${`grid gap-2.5 ${
                            isPhoneFrame ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                          }`}
                        >
                          ${visibleRooms.map((room) => {
                            const key = keyByRoomId.get(room.id);
                            const holder = key?.holderId ? userById.get(key.holderId) : undefined;
                            const isMaint = room.status === 'maintenance';
                            const isOverdue = key?.status === 'overdue';
                            const isFree = !isMaint && key?.status === 'available';
                            const isMine = key?.holderId === currentUser.id;
                            const countdown = key?.expectedReturnAt
                              ? formatCountdownClock(key.expectedReturnAt, nowMs)
                              : null;

                            const cardTone = isMine
                              ? 'border-[#BFDBFE] bg-[#EFF6FF]'
                              : isMaint || isOverdue
                                ? 'border-[#FECACA] bg-[#FEF2F2]'
                                : isFree
                                  ? 'border-[#E2E8F0] bg-white'
                                  : 'border-[#FDE68A] bg-[#FFFBEB]';

                            const dotTone = isMine
                              ? 'bg-[#1D4ED8]'
                              : isMaint || isOverdue
                                ? 'bg-[#DC2626]'
                                : isFree
                                  ? 'bg-[#059669]'
                                  : 'bg-[#D97706]';

                            return html`
                              <button
                                key=${room.id}
                                type="button"
                                onClick=${() => openRoomSheet(room)}
                                className=${`flex min-h-[104px] flex-col justify-between rounded-2xl border p-3 text-left transition-all hover:border-[#1D4ED8] ${cardTone}`}
                              >
                                <div className="flex w-full items-center justify-between gap-1.5">
                                  <span className="font-display text-base font-bold text-[#0F172A] tabular-nums">
                                    ${room.number}
                                  </span>
                                  ${holder
                                    ? html`
                                        <span
                                          className=${`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-semibold text-white ${
                                            isMine ? 'bg-[#1D4ED8]' : 'bg-[#0F172A]'
                                          }`}
                                        >
                                          ${getInitials(holder.fullName)}
                                        </span>
                                      `
                                    : isFree
                                      ? html`
                                          <${CheckCircle}
                                            weight="duotone"
                                            className="h-4 w-4 shrink-0 text-[#059669]"
                                          />
                                        `
                                      : html`
                                          <${Wrench}
                                            weight="duotone"
                                            className="h-4 w-4 shrink-0 text-[#DC2626]"
                                          />
                                        `}
                                </div>

                                <div className="mt-1.5 truncate text-xs font-medium text-[#334155]">
                                  ${room.name}
                                </div>

                                <div className="mt-2 flex w-full items-center justify-between gap-1 font-mono text-[10px] font-semibold tabular-nums">
                                  <span
                                    className=${`inline-flex items-center gap-1 truncate ${
                                      isMine
                                        ? 'text-[#1D4ED8]'
                                        : isMaint || isOverdue
                                          ? 'text-[#B91C1C]'
                                          : isFree
                                            ? 'text-[#065F46]'
                                            : 'text-[#B45309]'
                                    }`}
                                  >
                                    <span className=${`h-1.5 w-1.5 shrink-0 rounded-full ${dotTone}`} />
                                    <span className="truncate">
                                      ${isMine
                                        ? 'У вас'
                                        : isMaint
                                          ? 'Ремонт'
                                          : isFree
                                            ? 'Свободна'
                                            : countdown
                                              ? countdown.text
                                              : 'Занята'}
                                    </span>
                                  </span>
                                  <span className="shrink-0 text-[#94A3B8]">${key?.code}</span>
                                </div>
                              </button>
                            `;
                          })}
                        </div>
                      </div>
                    `
                  : html`
                      <div
                        className=${`grid gap-2.5 ${
                          isPhoneFrame ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                        }`}
                      >
                        ${visibleRooms.map((room) => {
                          const key = keyByRoomId.get(room.id);
                          const holder = key?.holderId ? userById.get(key.holderId) : undefined;
                          const isMaint = room.status === 'maintenance';
                          const isOverdue = key?.status === 'overdue';
                          const isFree = !isMaint && key?.status === 'available';
                          const isMine = key?.holderId === currentUser.id;

                          return html`
                            <button
                              key=${room.id}
                              type="button"
                              onClick=${() => openRoomSheet(room)}
                              className=${`flex min-h-[78px] w-full flex-col justify-between rounded-2xl border p-3.5 text-left transition-colors hover:border-[#1D4ED8] ${
                                isMine
                                  ? 'border-[#BFDBFE] bg-[#EFF6FF]'
                                  : isOverdue
                                    ? 'border-[#FECACA] bg-[#FEF2F2]'
                                    : 'border-[#E2E8F0] bg-white'
                              }`}
                            >
                              <div className="flex w-full items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-baseline gap-2">
                                    <span className="font-display text-base font-bold text-[#1D4ED8] tabular-nums">
                                      ${room.number}
                                    </span>
                                    <span className="truncate text-sm font-semibold text-[#0F172A]">
                                      ${room.name}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-xs text-[#64748B]">
                                    ${room.floor} этаж · ${room.type}
                                  </div>
                                </div>
                                ${key &&
                                html`
                                  <span className="shrink-0 font-mono text-xs font-semibold text-[#64748B]">
                                    ${key.code}
                                  </span>
                                `}
                              </div>

                              <div className="mt-3 flex w-full items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-semibold">
                                  ${isMaint
                                    ? html`
                                        <>
                                          <${Wrench}
                                            weight="duotone"
                                            className="h-3.5 w-3.5 shrink-0 text-[#DC2626]"
                                          />
                                          <span className="text-[#B91C1C]">На обслуживании</span>
                                        </>
                                      `
                                    : isOverdue
                                      ? html`
                                          <>
                                            <${WarningOctagon}
                                              weight="duotone"
                                              className="h-3.5 w-3.5 shrink-0 text-[#DC2626]"
                                            />
                                            <span className="text-[#B91C1C]">Просрочен</span>
                                          </>
                                        `
                                      : isFree
                                        ? html`
                                            <>
                                              <${CheckCircle}
                                                weight="duotone"
                                                className="h-3.5 w-3.5 shrink-0 text-[#059669]"
                                              />
                                              <span className="text-[#065F46]">Свободна</span>
                                            </>
                                          `
                                        : html`
                                            <>
                                              <${Key}
                                                weight="duotone"
                                                className="h-3.5 w-3.5 shrink-0 text-[#D97706]"
                                              />
                                              <span className=${isMine ? 'text-[#1D4ED8]' : 'text-[#B45309]'}>
                                                ${isMine ? 'У вас на руках' : 'Занята'}
                                              </span>
                                            </>
                                          `}
                                </span>
                                <span className="truncate text-[#64748B]">
                                  ${holder ? holder.fullName.split(' ')[0] : 'На вахте'}
                                </span>
                              </div>
                            </button>
                          `;
                        })}
                      </div>
                    `}
            </div>
          `}

          ${activeTab === 'my_keys' &&
          html`
            <div className="space-y-3.5">
              <div className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div>
                  <div className="text-xs font-medium text-[#64748B]">Ключей на руках</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[#0F172A] tabular-nums">
                    ${myKeys.length}
                  </div>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D4ED8]">
                  <${Key} weight="duotone" className="h-6 w-6 shrink-0" />
                </div>
              </div>

              ${myKeys.length === 0
                ? html`
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center">
                      <p className="text-sm text-[#64748B]">
                        У вас нет активных ключей — все комплекты находятся на вахте.
                      </p>
                      <button
                        type="button"
                        onClick=${() => setActiveTab('rooms')}
                        className="mt-4 min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                      >
                        Открыть схему аудиторий
                      </button>
                    </div>
                  `
                : html`
                    <div className="space-y-3">
                      ${myKeys.map((key) => {
                        const room = roomById.get(key.roomId);
                        const countdown = formatCountdownClock(key.expectedReturnAt, nowMs);
                        const prevHolder = key.previousHolderId
                          ? userById.get(key.previousHolderId)
                          : undefined;

                        return html`
                          <div
                            key=${key.id}
                            className="rounded-2xl border border-[#E2E8F0] bg-white p-4 text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-mono text-xs font-semibold text-[#1D4ED8]">
                                  ${key.code} · ${KEY_STATUS_LABELS[key.status]}
                                </div>
                                <h4 className="mt-1 font-display text-base font-bold text-[#0F172A]">
                                  Ауд. ${room?.number} — ${room?.name}
                                </h4>
                                ${prevHolder &&
                                html`
                                  <div className="mt-1 text-xs text-[#64748B]">
                                    Передал: ${prevHolder.fullName}
                                  </div>
                                `}
                              </div>

                              <div className="shrink-0 text-right">
                                <div className="text-[11px] font-medium text-[#64748B]">
                                  ${countdown.isOverdue ? 'Просрочка' : 'До возврата'}
                                </div>
                                <div
                                  className=${`font-mono text-base font-bold tabular-nums ${
                                    countdown.isOverdue ? 'text-[#DC2626]' : 'text-[#1D4ED8]'
                                  }`}
                                >
                                  ${countdown.text}
                                </div>
                              </div>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick=${() => {
                                  if (room) {
                                    openRoomSheet(room);
                                    setSheetMode('transfer');
                                  }
                                }}
                                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                              >
                                <${ArrowsLeftRight}
                                  weight="regular"
                                  className="h-4 w-4 shrink-0 text-[#1D4ED8]"
                                />
                                <span>Передать</span>
                              </button>
                              <button
                                type="button"
                                onClick=${() => handleQuickReturnKey(key)}
                                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#047857]"
                              >
                                <${ArrowUUpLeft} weight="regular" className="h-4 w-4 shrink-0" />
                                <span>Сдать ключ</span>
                              </button>
                            </div>
                          </div>
                        `;
                      })}
                    </div>
                  `}
            </div>
          `}

          ${activeTab === 'schedule' &&
          html`
            <div className="space-y-3">
              ${mySchedule.length === 0
                ? html`
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-10 text-center text-xs text-[#64748B]">
                      Расписание занятий пока пусто.
                    </div>
                  `
                : mySchedule.map((slot) => {
                    const room = roomById.get(slot.roomId);
                    const key = keyByRoomId.get(slot.roomId);
                    const teacher = userById.get(slot.teacherId);
                    const canTake =
                      key?.status === 'available' &&
                      room?.status === 'active' &&
                      currentUser.role !== 'technician';

                    return html`
                      <div
                        key=${slot.id}
                        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                            ${slot.startTime}–${slot.endTime}
                          </span>
                          <span
                            className=${`inline-flex items-center gap-1.5 font-semibold ${
                              slot.slotState === 'active' ? 'text-[#059669]' : 'text-[#64748B]'
                            }`}
                          >
                            <span
                              className=${`h-1.5 w-1.5 rounded-full ${
                                slot.slotState === 'active' ? 'bg-[#059669]' : 'bg-[#94A3B8]'
                              }`}
                            />
                            ${slot.slotState === 'active'
                              ? 'Идёт сейчас'
                              : slot.slotState === 'completed'
                                ? 'Завершено'
                                : 'По плану'}
                          </span>
                        </div>
                        <div className="mt-1.5 font-display text-sm font-bold text-[#0F172A]">
                          Ауд. ${room?.number} · ${slot.subject}
                        </div>
                        <div className="mt-1 text-xs text-[#64748B]">
                          Группа ${slot.groupName} · ${teacher?.fullName}
                        </div>
                        ${canTake &&
                        key &&
                        html`
                          <button
                            type="button"
                            onClick=${() => handleQuickTakeKey(key)}
                            className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                          >
                            <${Key} weight="regular" className="h-4 w-4 shrink-0" />
                            <span>Получить ключ ${key.code}</span>
                          </button>
                        `}
                      </div>
                    `;
                  })}
            </div>
          `}

          ${activeTab === 'defect' &&
          html`
            <form
              onSubmit=${handleDefectSubmit}
              className="mx-auto max-w-xl space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-5"
            >
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Регистрация заявки в АХЧ
              </h3>

              ${rooms.length === 0 &&
              html`
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#B45309]">
                  Нет зарегистрированных аудиторий. Добавьте аудиторию в панели администратора.
                </div>
              `}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Аудитория</label>
                <select
                  value=${defectRoomId}
                  onChange=${(e) => setDefectRoomId(e.target.value)}
                  disabled=${rooms.length === 0}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none disabled:opacity-60"
                  required
                >
                  ${rooms.length === 0
                    ? html`<option value="">Нет аудиторий</option>`
                    : rooms.map(
                        (r) => html`
                          <option key=${r.id} value=${r.id}>
                            Ауд. ${r.number} — ${r.name}
                          </option>
                        `,
                      )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                  Категория неисправности
                </label>
                <div className="flex flex-wrap gap-2">
                  ${DEFECT_CATEGORIES.map(
                    (cat) => html`
                      <button
                        key=${cat}
                        type="button"
                        onClick=${() => setDefectCategory(cat)}
                        className=${`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                          defectCategory === cat
                            ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]'
                        }`}
                      >
                        ${cat}
                      </button>
                    `,
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Приоритет</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  ${[
                    { id: 'low', label: 'Низкий' },
                    { id: 'medium', label: 'Средний' },
                    { id: 'high', label: 'Высокий' },
                    { id: 'critical', label: 'Критический' },
                  ].map(
                    (p) => html`
                      <button
                        key=${p.id}
                        type="button"
                        onClick=${() => setDefectPriority(p.id)}
                        className=${`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors ${
                          defectPriority === p.id
                            ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]'
                        }`}
                      >
                        ${p.label}
                      </button>
                    `,
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                  Фотофиксация
                </label>
                ${defectPhoto
                  ? html`
                      <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0]">
                        <img
                          src=${defectPhoto}
                          alt="Предпросмотр неисправности"
                          className="aspect-[4/3] w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick=${() => setDefectPhoto(null)}
                          className="absolute top-2 right-2 min-h-[36px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] shadow-sm"
                        >
                          Удалить фото
                        </button>
                      </div>
                    `
                  : html`
                      <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center transition-colors hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40">
                        <div className="flex items-center gap-2 text-[#1D4ED8]">
                          <${Camera} weight="duotone" className="h-5 w-5 shrink-0" />
                          <${UploadSimple} weight="regular" className="h-4 w-4 shrink-0" />
                        </div>
                        <span className="text-xs font-semibold text-[#0F172A]">
                          Сделать снимок или прикрепить файл
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          capture="environment"
                          onChange=${handlePhotoUpload}
                          className="sr-only"
                        />
                      </label>
                    `}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                  Описание неисправности
                </label>
                <textarea
                  rows=${3}
                  value=${defectDesc}
                  onChange=${(e) => setDefectDesc(e.target.value)}
                  placeholder="Укажите суть проблемы и влияние на проведение занятий..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  required
                  minLength=${5}
                ></textarea>
              </div>

              ${defectError &&
              html`
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-semibold text-[#B91C1C]">
                  ${defectError}
                </div>
              `}

              <button
                type="submit"
                disabled=${defectBusy || rooms.length === 0 || !defectRoomId}
                className="min-h-[48px] w-full rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
              >
                ${defectBusy ? 'Отправка...' : 'Направить заявку в АХЧ'}
              </button>
            </form>
          `}
        </div>

        <nav
          aria-label="Навигация терминала"
          className="pb-safe absolute inset-x-0 bottom-0 z-20 grid h-16 grid-cols-4 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md"
        >
          ${[
            { id: 'rooms', label: 'Аудитории', icon: Buildings, count: 0 },
            { id: 'my_keys', label: 'Ключи', icon: Key, count: myKeys.length },
            { id: 'schedule', label: 'План', icon: CalendarCheck, count: 0 },
            { id: 'defect', label: 'АХЧ', icon: Wrench, count: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return html`
              <button
                key=${item.id}
                type="button"
                onClick=${() => setActiveTab(item.id)}
                className=${`relative flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active ? 'text-[#1D4ED8]' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <${Icon} weight=${active ? 'fill' : 'regular'} className="h-5 w-5 shrink-0" />
                  ${item.count > 0 &&
                  html`
                    <span className="absolute -top-1 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1D4ED8] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                      ${item.count}
                    </span>
                  `}
                </div>
                <span className="max-w-full truncate text-[11px] font-semibold tracking-tight">
                  ${item.label}
                </span>
              </button>
            `;
          })}
        </nav>

        ${sheetRoom &&
        sheetKey &&
        html`
          <div
            className="rf-fade-in absolute inset-0 z-30 flex items-end bg-[#0F172A]/45 backdrop-blur-[2px]"
            onClick=${() => setSheetRoom(null)}
          >
            <div
              className="rf-sheet-up pb-safe w-full rounded-t-3xl border-t border-[#E2E8F0] bg-white p-5 text-[#0F172A] shadow-2xl"
              onClick=${(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#CBD5E1]" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-[#1D4ED8]">
                    ${sheetKey.code}
                  </div>
                  <h4 className="font-display text-base font-bold text-[#0F172A]">
                    Аудитория ${sheetRoom.number} — ${sheetRoom.name}
                  </h4>
                  <div className="mt-1 text-xs text-[#64748B]">
                    ${sheetHolder
                      ? `Держатель: ${sheetHolder.fullName}`
                      : 'Находится на вахте корпуса'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick=${() => setSheetRoom(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  aria-label="Закрыть"
                >
                  <${X} weight="regular" className="h-4 w-4 shrink-0" />
                </button>
              </div>

              ${sheetMode === 'menu'
                ? html`
                    <div className="mt-5 space-y-2.5">
                      ${sheetKey.status === 'available' &&
                      sheetRoom.status === 'active' &&
                      currentUser.role !== 'technician' &&
                      html`
                        <button
                          type="button"
                          disabled=${sheetBusy}
                          onClick=${() => handleQuickTakeKey(sheetKey)}
                          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                        >
                          <${Key} weight="regular" className="h-4 w-4 shrink-0" />
                          <span>Получить ключ</span>
                        </button>
                      `}

                      ${sheetKey.status !== 'available' &&
                      (sheetKey.holderId === currentUser.id ||
                        currentUser.role === 'admin' ||
                        currentUser.role === 'super_admin') &&
                      html`
                        <>
                          <button
                            type="button"
                            disabled=${sheetBusy}
                            onClick=${() => setSheetMode('transfer')}
                            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                          >
                            <${ArrowsLeftRight}
                              weight="regular"
                              className="h-4 w-4 shrink-0 text-[#1D4ED8]"
                            />
                            <span>Передать коллеге</span>
                          </button>
                          <button
                            type="button"
                            disabled=${sheetBusy}
                            onClick=${() => handleQuickReturnKey(sheetKey)}
                            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] text-sm font-semibold text-white hover:bg-[#047857]"
                          >
                            <${ArrowUUpLeft} weight="regular" className="h-4 w-4 shrink-0" />
                            <span>Сдать ключ на вахту</span>
                          </button>
                        </>
                      `}

                      <button
                        type="button"
                        onClick=${() => {
                          setDefectRoomId(sheetRoom.id);
                          setSheetRoom(null);
                          setActiveTab('defect');
                        }}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                      >
                        <${Camera} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                        <span>Оформить заявку в АХЧ</span>
                      </button>
                    </div>
                  `
                : html`
                    <form onSubmit=${handleConfirmTransfer} className="mt-5 space-y-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                          Получатель ключа
                        </label>
                        <select
                          value=${transferTargetId}
                          onChange=${(e) => setTransferTargetId(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                          required
                        >
                          ${transferCandidates.map(
                            (u) => html`
                              <option key=${u.id} value=${u.id}>
                                ${u.fullName} (${u.telegramHandle})
                              </option>
                            `,
                          )}
                        </select>
                      </div>
                      <input
                        type="text"
                        value=${sheetNote}
                        onChange=${(e) => setSheetNote(e.target.value)}
                        placeholder="Примечание для журнала (необязательно)"
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick=${() => setSheetMode('menu')}
                          className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                        >
                          Назад
                        </button>
                        <button
                          type="submit"
                          disabled=${sheetBusy}
                          className="min-h-[44px] rounded-xl bg-[#1D4ED8] text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                        >
                          ${sheetBusy ? 'Передача...' : 'Передать ключ'}
                        </button>
                      </div>
                    </form>
                  `}
            </div>
          </div>
        `}
      </div>
    </div>
  `;
};
