import { html, useMemo, useState } from '/vendor/react-runtime.js';
import {
  ArrowUUpLeft,
  BellRinging,
  Clock,
  ClipboardText,
  Key,
  ListBullets,
  MagnifyingGlass,
  MapTrifold,
} from '../Icons.js';
import { useLiveClock } from '../../hooks/useLiveClock.js';
import { formatRelativeMinutes } from '../../utils/formatters.js';
import { FloorBlueprint } from './FloorBlueprint.js';
import { KeyRackBoard } from './KeyRackBoard.js';

const BELL_SLOTS = [
  { id: 'b1', num: '1 пара', startMin: 8 * 60 + 30, endMin: 10 * 60, time: '08:30–10:00' },
  { id: 'b2', num: '2 пара', startMin: 10 * 60 + 15, endMin: 11 * 60 + 45, time: '10:15–11:45' },
  { id: 'b3', num: '3 пара', startMin: 12 * 60 + 15, endMin: 13 * 60 + 45, time: '12:15–13:45' },
  { id: 'b4', num: '4 пара', startMin: 14 * 60, endMin: 15 * 60 + 30, time: '14:00–15:30' },
];

function pad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export const OverviewRoomsView = ({
  institutions,
  rooms,
  keys,
  users,
  schedule,
  defects,
  auditLogs,
  currentUser,
  selectedRoomId,
  onSelectRoom,
  onOpenKeyAction,
  onSendReminder,
  onOpenCreateRoom,
  onOpenAccess,
}) => {
  const nowMs = useLiveClock(1000);
  const [search, setSearch] = useState('');
  const [floorFilter, setFloorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [layoutMode, setLayoutMode] = useState('blueprint');

  const keyByRoomId = useMemo(() => new Map(keys.map((k) => [k.roomId, k])), [keys]);
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const instById = useMemo(() => new Map(institutions.map((i) => [i.id, i])), [institutions]);

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [rooms],
  );

  const metrics = useMemo(() => {
    const totalRooms = rooms.length;
    const freeRooms = rooms.filter((r) => {
      const k = keyByRoomId.get(r.id);
      return r.status === 'active' && k?.status === 'available';
    }).length;
    const keysInHand = keys.filter(
      (k) => k.status === 'issued' || k.status === 'transferred' || k.status === 'overdue',
    ).length;
    const overdueCount = keys.filter((k) => k.status === 'overdue').length;
    const openDefects = defects.filter((d) => d.status !== 'resolved').length;
    return { totalRooms, freeRooms, keysInHand, overdueCount, openDefects };
  }, [rooms, keys, defects, keyByRoomId]);

  const bellDynamics = useMemo(() => {
    const nowDate = new Date(nowMs);
    const totalSecToday =
      nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();
    const dayStartSec = BELL_SLOTS[0].startMin * 60;
    const dayEndSec = BELL_SLOTS[BELL_SLOTS.length - 1].endMin * 60;

    let headline = 'Учебный день завершён';
    let countdown = '';
    let activeProgressPct = 0;

    if (totalSecToday < dayStartSec) {
      const diff = dayStartSec - totalSecToday;
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      headline = 'До начала 1-й пары';
      countdown = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
    } else if (totalSecToday <= dayEndSec) {
      const currentSlot = BELL_SLOTS.find(
        (b) => totalSecToday >= b.startMin * 60 && totalSecToday < b.endMin * 60,
      );
      if (currentSlot) {
        const startS = currentSlot.startMin * 60;
        const endS = currentSlot.endMin * 60;
        activeProgressPct = Math.min(
          100,
          Math.max(4, ((totalSecToday - startS) / (endS - startS)) * 100),
        );
        const rem = endS - totalSecToday;
        headline = `Идёт ${currentSlot.num} · до звонка`;
        countdown = `${pad2(Math.floor(rem / 60))}:${pad2(rem % 60)}`;
      } else {
        const nextSlot = BELL_SLOTS.find((b) => totalSecToday < b.startMin * 60);
        if (nextSlot) {
          const rem = nextSlot.startMin * 60 - totalSecToday;
          headline = `Перемена · ${nextSlot.num} через`;
          countdown = `${pad2(Math.floor(rem / 60))}:${pad2(rem % 60)}`;
        }
      }
    } else {
      const secToTomorrowFirst = 24 * 3600 - totalSecToday + dayStartSec;
      const h = Math.floor(secToTomorrowFirst / 3600);
      const m = Math.floor((secToTomorrowFirst % 3600) / 60);
      headline = 'Занятия завершены · 1 пара через';
      countdown = `${pad2(h)} ч ${pad2(m)} м`;
    }

    const slotsWithState = BELL_SLOTS.map((slot) => {
      const startS = slot.startMin * 60;
      const endS = slot.endMin * 60;
      const state =
        totalSecToday >= endS ? 'done' : totalSecToday >= startS ? 'active' : 'upcoming';
      const progress =
        state === 'done' ? 100 : state === 'active' ? activeProgressPct : 0;
      return { ...slot, state, progress };
    });

    return { headline, countdown, slotsWithState };
  }, [nowMs]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((room) => {
      const key = keyByRoomId.get(room.id);
      const holder = key?.holderId ? userById.get(key.holderId) : undefined;
      const resp = room.responsibleTeacherId ? userById.get(room.responsibleTeacherId) : undefined;

      if (floorFilter !== 'all' && room.floor !== floorFilter) return false;
      if (statusFilter === 'available' && (room.status !== 'active' || key?.status !== 'available')) {
        return false;
      }
      if (
        statusFilter === 'in_use' &&
        key?.status !== 'issued' &&
        key?.status !== 'transferred'
      ) {
        return false;
      }
      if (statusFilter === 'overdue' && key?.status !== 'overdue') return false;
      if (statusFilter === 'maintenance' && room.status !== 'maintenance') return false;

      if (q) {
        const hay = [
          room.number,
          room.name,
          room.building,
          key?.code || '',
          holder?.fullName || '',
          resp?.fullName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rooms, floorFilter, statusFilter, search, keyByRoomId, userById]);

  const liveClockStr = useMemo(() => {
    return new Date(nowMs).toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [nowMs]);

  const recentEvents = useMemo(() => auditLogs.slice(0, 6), [auditLogs]);
  const canManage = currentUser.role === 'super_admin' || currentUser.role === 'admin';

  return html`
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:col-span-7">
          <div className="col-span-2 rounded-2xl bg-[#0F172A] p-4 text-white shadow-xs sm:col-span-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8]">
              <${Clock} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
              <span className="truncate">Время вахты</span>
            </div>
            <div className="mt-2 font-mono text-xl font-bold tracking-tight tabular-nums">
              ${liveClockStr}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="text-[11px] font-medium text-[#64748B]">Свободно</div>
            <div className="mt-2 font-display text-2xl font-extrabold text-[#0F766E] tabular-nums">
              ${metrics.freeRooms}
              <span className="text-sm font-medium text-[#94A3B8]"> / ${metrics.totalRooms}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="text-[11px] font-medium text-[#64748B]">Ключи на руках</div>
            <div className="mt-2 font-display text-2xl font-extrabold text-[#B45309] tabular-nums">
              ${metrics.keysInHand}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="text-[11px] font-medium text-[#64748B]">Просрочено</div>
            <div
              className=${`mt-2 font-display text-2xl font-extrabold tabular-nums ${
                metrics.overdueCount > 0 ? 'text-[#BE123C]' : 'text-[#0F172A]'
              }`}
            >
              ${metrics.overdueCount}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="text-[11px] font-medium text-[#64748B]">Заявки АХЧ</div>
            <div className="mt-2 font-display text-2xl font-extrabold text-[#1D4ED8] tabular-nums">
              ${metrics.openDefects}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#0F172A]">
              <${BellRinging} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span className="truncate">${bellDynamics.headline}</span>
            </div>
            ${bellDynamics.countdown &&
            html`
              <span className="shrink-0 font-mono text-xs font-bold text-[#1D4ED8] tabular-nums">
                ${bellDynamics.countdown}
              </span>
            `}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            ${bellDynamics.slotsWithState.map(
              (slot) => html`
                <div
                  key=${slot.id}
                  className=${`rounded-xl border px-3 py-2 text-xs ${
                    slot.state === 'active'
                      ? 'border-[#1D4ED8]/30 bg-[#EFF6FF]'
                      : slot.state === 'done'
                        ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8]'
                        : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <div className="font-display text-xs font-bold">${slot.num}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#64748B] tabular-nums">
                    ${slot.time}
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                    <div
                      className=${`h-full rounded-full transition-all duration-500 ${
                        slot.state === 'active'
                          ? 'bg-[#1D4ED8]'
                          : slot.state === 'done'
                            ? 'bg-[#0F766E]'
                            : 'bg-transparent'
                      }`}
                      style=${{ width: `${slot.progress}%` }}
                    ></div>
                  </div>
                </div>
              `,
            )}
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
            ${[
              { id: 'all', label: 'Все' },
              { id: 'available', label: 'Свободны' },
              { id: 'in_use', label: 'Заняты' },
              { id: 'overdue', label: 'Просрочка' },
              { id: 'maintenance', label: 'Ремонт' },
            ].map(
              (tab) => html`
                <button
                  key=${tab.id}
                  type="button"
                  onClick=${() => setStatusFilter(tab.id)}
                  className=${`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  ${tab.label}
                </button>
              `,
            )}
          </div>

          ${floors.length > 0 &&
          html`
            <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-[#F1F5F9] p-1">
              <button
                type="button"
                onClick=${() => setFloorFilter('all')}
                className=${`min-h-[30px] shrink-0 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  floorFilter === 'all'
                    ? 'bg-white text-[#0F172A] shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Все этажи
              </button>
              ${floors.map(
                (fl) => html`
                  <button
                    key=${fl}
                    type="button"
                    onClick=${() => setFloorFilter(fl)}
                    className=${`min-h-[30px] shrink-0 rounded-lg px-2.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                      floorFilter === fl
                        ? 'bg-white text-[#1D4ED8] shadow-2xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    ${fl} эт.
                  </button>
                `,
              )}
            </div>
          `}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-60">
            <${MagnifyingGlass}
              weight="regular"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            />
            <input
              type="search"
              value=${search}
              onChange=${(e) => setSearch(e.target.value)}
              placeholder="Номер, кабинет, ФИО..."
              className="min-h-[38px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F1F5F9] p-1 sm:flex">
            <button
              type="button"
              onClick=${() => setLayoutMode('blueprint')}
              className=${`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'blueprint'
                  ? 'bg-white text-[#0F172A] shadow-2xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <${MapTrifold} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>План</span>
            </button>
            <button
              type="button"
              onClick=${() => setLayoutMode('grid')}
              className=${`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'grid'
                  ? 'bg-white text-[#0F172A] shadow-2xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <${ListBullets} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>Список</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          ${filteredRooms.length === 0
            ? html`
                <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  ${rooms.length === 0
                    ? html`
                        <>
                          <p className="font-display text-base font-bold text-[#0F172A]">
                            ${institutions.length === 0
                              ? 'Система готова к настройке и тестированию'
                              : 'Аудитории ещё не добавлены'}
                          </p>
                          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#64748B]">
                            ${institutions.length === 0
                              ? 'Начните с создания первого учебного корпуса в разделе «Корпуса и доступ», затем добавьте аудитории, сотрудников и расписание.'
                              : 'Зарегистрируйте первую аудиторию — комплект ключа на вахте создастся автоматически.'}
                          </p>
                          ${canManage &&
                          html`
                            <div className="mt-5 flex justify-center">
                              ${institutions.length === 0
                                ? html`
                                    <button
                                      type="button"
                                      onClick=${onOpenAccess}
                                      className="min-h-[42px] rounded-xl bg-[#1D4ED8] px-5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                                    >
                                      Создать учебный корпус
                                    </button>
                                  `
                                : html`
                                    <button
                                      type="button"
                                      onClick=${onOpenCreateRoom}
                                      className="min-h-[42px] rounded-xl bg-[#1D4ED8] px-5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                                    >
                                      Добавить первую аудиторию
                                    </button>
                                  `}
                            </div>
                          `}
                        </>
                      `
                    : html`
                        <>
                          <p className="text-sm font-medium text-[#64748B]">
                            По выбранным фильтрам аудитории не найдены.
                          </p>
                          <div className="mt-4 flex flex-wrap justify-center gap-3">
                            <button
                              type="button"
                              onClick=${() => {
                                setSearch('');
                                setFloorFilter('all');
                                setStatusFilter('all');
                              }}
                              className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                            >
                              Сбросить фильтры
                            </button>
                            ${canManage &&
                            html`
                              <button
                                type="button"
                                onClick=${onOpenCreateRoom}
                                className="min-h-[40px] rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                              >
                                Добавить аудиторию
                              </button>
                            `}
                          </div>
                        </>
                      `}
                </div>
              `
            : layoutMode === 'blueprint'
              ? html`
                  <${FloorBlueprint}
                    rooms=${filteredRooms}
                    keys=${keys}
                    users=${users}
                    schedule=${schedule}
                    defects=${defects}
                    currentUser=${currentUser}
                    nowMs=${nowMs}
                    selectedRoomId=${selectedRoomId}
                    onSelectRoom=${onSelectRoom}
                    onOpenKeyAction=${onOpenKeyAction}
                    onSendReminder=${onSendReminder}
                  />
                `
              : html`
                  <>
                    <div className="space-y-3 md:hidden">
                      ${filteredRooms.map((room) => {
                        const key = keyByRoomId.get(room.id);
                        const holder = key?.holderId ? userById.get(key.holderId) : undefined;
                        const inst = instById.get(room.institutionId);
                        const canAct =
                          key &&
                          currentUser.role !== 'technician' &&
                          (currentUser.role !== 'teacher' ||
                            key.status === 'available' ||
                            key.holderId === currentUser.id);

                        return html`
                          <div
                            key=${room.id}
                            onClick=${() => onSelectRoom(room)}
                            className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-base font-bold text-[#1D4ED8] tabular-nums">
                                    ${room.number}
                                  </span>
                                  <span className="truncate font-display text-sm font-bold text-[#0F172A]">
                                    ${room.name}
                                  </span>
                                </div>
                                <div className="mt-1 text-xs text-[#64748B]">
                                  ${inst?.shortName} · ${room.floor} эт. · ${room.type}
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-semibold text-[#475569]">
                                ${key?.code || '—'}
                              </span>
                            </div>

                            <div
                              className="mt-3 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3"
                              onClick=${(e) => e.stopPropagation()}
                            >
                              <span className="truncate text-xs font-medium text-[#475569]">
                                ${holder ? holder.fullName : 'Ключ на вахте'}
                              </span>
                              ${canAct &&
                              key &&
                              key.status === 'available' &&
                              html`
                                <button
                                  type="button"
                                  onClick=${() => onOpenKeyAction('issue', key)}
                                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white"
                                >
                                  <${Key} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                  <span>${currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}</span>
                                </button>
                              `}
                              ${canAct &&
                              key &&
                              key.status !== 'available' &&
                              html`
                                <button
                                  type="button"
                                  onClick=${() => onOpenKeyAction('return', key)}
                                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3.5 text-xs font-semibold text-[#0F766E]"
                                >
                                  <${ArrowUUpLeft} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                  <span>Принять</span>
                                </button>
                              `}
                            </div>
                          </div>
                        `;
                      })}
                    </div>

                    <div className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:block">
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                              <th className="px-4 py-3 font-semibold">Аудитория</th>
                              <th className="px-4 py-3 font-semibold">Корпус и этаж</th>
                              <th className="px-4 py-3 font-semibold">Ключ</th>
                              <th className="px-4 py-3 font-semibold">Держатель</th>
                              <th className="px-4 py-3 text-right font-semibold">Операции</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1F5F9]">
                            ${filteredRooms.map((room) => {
                              const key = keyByRoomId.get(room.id);
                              const holder = key?.holderId ? userById.get(key.holderId) : undefined;
                              const inst = instById.get(room.institutionId);
                              const canAct =
                                key &&
                                currentUser.role !== 'technician' &&
                                (currentUser.role !== 'teacher' ||
                                  key.status === 'available' ||
                                  key.holderId === currentUser.id);
                              return html`
                                <tr
                                  key=${room.id}
                                  onClick=${() => onSelectRoom(room)}
                                  className="cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                                >
                                  <td className="px-4 py-3.5">
                                    <span className="font-mono text-sm font-bold text-[#1D4ED8]">
                                      ${room.number}
                                    </span>{' '}
                                    <span className="font-semibold text-[#0F172A]">${room.name}</span>
                                  </td>
                                  <td className="px-4 py-3.5 text-[#64748B]">
                                    ${inst?.shortName} · ${room.floor} эт.
                                  </td>
                                  <td className="px-4 py-3.5 font-mono font-semibold text-[#0F172A]">
                                    ${key?.code || '—'}
                                  </td>
                                  <td className="px-4 py-3.5 text-[#0F172A]">
                                    ${holder ? holder.fullName : 'На вахте'}
                                  </td>
                                  <td
                                    className="px-4 py-3.5 text-right"
                                    onClick=${(e) => e.stopPropagation()}
                                  >
                                    ${canAct &&
                                    key &&
                                    key.status === 'available' &&
                                    html`
                                      <button
                                        type="button"
                                        onClick=${() => onOpenKeyAction('issue', key)}
                                        className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E40AF]"
                                      >
                                        ${currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}
                                      </button>
                                    `}
                                    ${canAct &&
                                    key &&
                                    key.status !== 'available' &&
                                    html`
                                      <button
                                        type="button"
                                        onClick=${() => onOpenKeyAction('return', key)}
                                        className="rounded-lg bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
                                      >
                                        Принять
                                      </button>
                                    `}
                                  </td>
                                </tr>
                              `;
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                `}
        </div>

        <div className="space-y-5 xl:col-span-4">
          <${KeyRackBoard}
            rooms=${rooms}
            keys=${keys}
            users=${users}
            currentUser=${currentUser}
            nowMs=${nowMs}
            onOpenKeyAction=${onOpenKeyAction}
            onSelectRoom=${onSelectRoom}
          />

          <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <${ClipboardText} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                <h3 className="truncate font-display text-sm font-bold text-[#0F172A]">
                  Журнал дежурной вахты
                </h3>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-medium text-[#64748B] tabular-nums">
                ${recentEvents.length} посл.
              </span>
            </div>

            <div className="divide-y divide-[#F1F5F9]">
              ${recentEvents.length === 0
                ? html`
                    <div className="px-4 py-8 text-center text-xs text-[#64748B]">
                      Записей на вахте пока нет.
                    </div>
                  `
                : recentEvents.map((ev) => {
                    const room = ev.roomId ? roomById.get(ev.roomId) : undefined;
                    return html`
                      <button
                        key=${ev.id}
                        type="button"
                        disabled=${!room}
                        onClick=${() => room && onSelectRoom(room)}
                        className="block w-full px-4 py-3 text-left transition-colors hover:bg-[#F8FAFC] disabled:cursor-default"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-[#0F172A]">${ev.summary}</span>
                          <span className="shrink-0 font-mono text-[11px] text-[#64748B] tabular-nums">
                            ${formatRelativeMinutes(ev.createdAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#64748B]">${ev.details}</div>
                      </button>
                    `;
                  })}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
};
