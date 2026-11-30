import React, { useMemo, useState } from 'react';
import {
  BellRinging,
  Clock,
  ClipboardText,
  ListBullets,
  MagnifyingGlass,
  MapTrifold,
} from '@phosphor-icons/react';
import { useLiveClock } from '../../hooks/useLiveClock.ts';
import type {
  AuditLogEntry,
  DefectReport,
  Institution,
  KeyAsset,
  Room,
  ScheduleSlot,
  UserProfile,
} from '../../types/roomflow.ts';
import { formatRelativeMinutes } from '../../utils/formatters.ts';
import type { KeyModalMode } from '../modals/KeyActionModal.tsx';
import { FloorBlueprint } from './FloorBlueprint.tsx';
import { KeyRackBoard } from './KeyRackBoard.tsx';

interface OverviewRoomsViewProps {
  institutions: Institution[];
  rooms: Room[];
  keys: KeyAsset[];
  users: UserProfile[];
  schedule: ScheduleSlot[];
  defects: DefectReport[];
  auditLogs: AuditLogEntry[];
  currentUser: UserProfile;
  selectedRoomId: string | null;
  onSelectRoom: (room: Room) => void;
  onOpenKeyAction: (mode: KeyModalMode, keyAsset: KeyAsset) => void;
  onSendReminder: (room: Room, holder: UserProfile) => Promise<void>;
  onOpenCreateRoom: () => void;
  onOpenAccess: () => void;
}

type StatusFilter = 'all' | 'available' | 'in_use' | 'overdue' | 'maintenance';
type LayoutMode = 'blueprint' | 'grid';

interface BellSlotDef {
  id: string;
  num: string;
  startMin: number;
  endMin: number;
  time: string;
}

const BELL_SLOTS: BellSlotDef[] = [
  { id: 'b1', num: '1 пара', startMin: 8 * 60 + 30, endMin: 10 * 60, time: '08:30–10:00' },
  { id: 'b2', num: '2 пара', startMin: 10 * 60 + 15, endMin: 11 * 60 + 45, time: '10:15–11:45' },
  { id: 'b3', num: '3 пара', startMin: 12 * 60 + 15, endMin: 13 * 60 + 45, time: '12:15–13:45' },
  { id: 'b4', num: '4 пара', startMin: 14 * 60, endMin: 15 * 60 + 30, time: '14:00–15:30' },
];

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export const OverviewRoomsView: React.FC<OverviewRoomsViewProps> = ({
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
  const [floorFilter, setFloorFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('blueprint');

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
      const state: 'done' | 'active' | 'upcoming' =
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

  return (
    <div className="space-y-5">
      {/* Top Row: Institutional KPI Ledger + Bell Schedule Bar */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#D5D0C7] overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] sm:grid-cols-5 sm:divide-y-0 xl:col-span-7">
          <div className="col-span-2 bg-[#1E242B] px-4 py-3 text-[#F4F2ED] sm:col-span-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#A4ABB5]">
              <Clock weight="regular" className="h-3.5 w-3.5 text-[#C89B4B]" />
              Время вахты
            </div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-white">
              {liveClockStr}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[#5C626B]">Свободно аудиторий</div>
            <div className="mt-1 font-display text-xl font-bold text-[#1E6B4B] tabular-nums">
              {metrics.freeRooms}
              <span className="text-sm font-medium text-[#8B857A]"> / {metrics.totalRooms}</span>
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[#5C626B]">Ключей на руках</div>
            <div className="mt-1 font-display text-xl font-bold text-[#9A6B21] tabular-nums">
              {metrics.keysInHand}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[#5C626B]">Просрочено</div>
            <div
              className={`mt-1 font-display text-xl font-bold tabular-nums ${
                metrics.overdueCount > 0 ? 'text-[#A82828]' : 'text-[#1C2026]'
              }`}
            >
              {metrics.overdueCount}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[#5C626B]">Заявки АХЧ</div>
            <div className="mt-1 font-display text-xl font-bold text-[#1F487E] tabular-nums">
              {metrics.openDefects}
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] xl:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#D5D0C7] bg-[#EFECE6] px-4 py-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#1C2026]">
              <BellRinging weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
              <span>{bellDynamics.headline}</span>
            </div>
            {bellDynamics.countdown && (
              <span className="font-mono text-xs font-semibold text-[#1F487E] tabular-nums">
                {bellDynamics.countdown}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 divide-x divide-y divide-[#D5D0C7] sm:grid-cols-4 sm:divide-y-0">
            {bellDynamics.slotsWithState.map((slot) => (
              <div
                key={slot.id}
                className={`px-3 py-2 text-xs ${
                  slot.state === 'active'
                    ? 'bg-[#E9EFF7]'
                    : slot.state === 'done'
                      ? 'bg-[#EFECE6]/70 text-[#8B857A]'
                      : 'bg-[#F7F6F2]'
                }`}
              >
                <div className="font-display text-xs font-bold">{slot.num}</div>
                <div className="mt-0.5 font-mono text-[10px] text-[#5C626B] tabular-nums">
                  {slot.time}
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#D5D0C7]">
                  <div
                    className={`h-full transition-all duration-500 ${
                      slot.state === 'active'
                        ? 'bg-[#1F487E]'
                        : slot.state === 'done'
                          ? 'bg-[#1E6B4B]/60'
                          : 'bg-transparent'
                    }`}
                    style={{ width: `${slot.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Filter & View Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: 'Все аудитории' },
                { id: 'available', label: 'Свободны' },
                { id: 'in_use', label: 'Заняты' },
                { id: 'overdue', label: 'Просрочка' },
                { id: 'maintenance', label: 'На ремонте' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[32px] rounded px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-[#1E242B] text-white'
                    : 'text-[#5C626B] hover:bg-[#EAE7E1] hover:text-[#1C2026]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="hidden h-5 w-px bg-[#D5D0C7] sm:block" />

          <div className="flex items-center gap-1 rounded-md border border-[#D5D0C7] bg-[#EAE7E1] p-0.5">
            <button
              type="button"
              onClick={() => setFloorFilter('all')}
              className={`min-h-[28px] rounded px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                floorFilter === 'all'
                  ? 'bg-[#F7F6F2] text-[#1C2026] shadow-xs'
                  : 'text-[#5C626B] hover:text-[#1C2026]'
              }`}
            >
              Все этажи
            </button>
            {floors.map((fl) => (
              <button
                key={fl}
                type="button"
                onClick={() => setFloorFilter(fl)}
                className={`min-h-[28px] rounded px-2.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  floorFilter === fl
                    ? 'bg-[#F7F6F2] text-[#1F487E] shadow-xs'
                    : 'text-[#5C626B] hover:text-[#1C2026]'
                }`}
              >
                {fl} эт.
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              weight="regular"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B857A]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Номер, аудитория, преподаватель..."
              className="min-h-[34px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 pr-3 pl-9 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-md border border-[#D5D0C7] bg-[#EAE7E1] p-0.5">
            <button
              type="button"
              onClick={() => setLayoutMode('blueprint')}
              className={`flex min-h-[30px] items-center gap-1.5 rounded px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'blueprint'
                  ? 'bg-[#F7F6F2] text-[#1C2026] shadow-xs'
                  : 'text-[#5C626B] hover:text-[#1C2026]'
              }`}
            >
              <MapTrifold weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
              План этажа
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              className={`flex min-h-[30px] items-center gap-1.5 rounded px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'grid'
                  ? 'bg-[#F7F6F2] text-[#1C2026] shadow-xs'
                  : 'text-[#5C626B] hover:text-[#1C2026]'
              }`}
            >
              <ListBullets weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
              Таблица
            </button>
          </div>
        </div>
      </div>

      {/* Main 12-Column Operational Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          {filteredRooms.length === 0 ? (
            <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-6 py-12 text-center">
              {rooms.length === 0 ? (
                <>
                  <p className="text-sm font-semibold text-[#1C2026]">
                    {institutions.length === 0
                      ? 'Приложение готово к настройке и тестированию'
                      : 'Аудитории ещё не добавлены'}
                  </p>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#5C626B]">
                    {institutions.length === 0
                      ? 'Начните с создания первого учебного корпуса в разделе «Корпуса и доступ», затем добавьте аудитории, преподавателей и расписание.'
                      : 'Зарегистрируйте первую аудиторию — для неё автоматически создастся комплект ключа на вахте.'}
                  </p>
                  {canManage && (
                    <div className="mt-4 flex justify-center gap-3">
                      {institutions.length === 0 ? (
                        <button
                          type="button"
                          onClick={onOpenAccess}
                          className="min-h-[34px] rounded-md bg-[#1F487E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68]"
                        >
                          Создать корпус
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onOpenCreateRoom}
                          className="min-h-[34px] rounded-md bg-[#1F487E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68]"
                        >
                          Добавить аудиторию
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-[#5C626B]">
                    По заданным критериям аудитории не найдены.
                  </p>
                  <div className="mt-4 flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setFloorFilter('all');
                        setStatusFilter('all');
                      }}
                      className="min-h-[34px] rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-4 py-1.5 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                    >
                      Сбросить фильтры
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={onOpenCreateRoom}
                        className="min-h-[34px] rounded-md bg-[#1F487E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68]"
                      >
                        Добавить аудиторию
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : layoutMode === 'blueprint' ? (
            <FloorBlueprint
              rooms={filteredRooms}
              keys={keys}
              users={users}
              schedule={schedule}
              defects={defects}
              currentUser={currentUser}
              nowMs={nowMs}
              selectedRoomId={selectedRoomId}
              onSelectRoom={onSelectRoom}
              onOpenKeyAction={onOpenKeyAction}
              onSendReminder={onSendReminder}
            />
          ) : (
            <div className="overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D5D0C7] bg-[#EFECE6] text-[#5C626B]">
                      <th className="px-4 py-3 font-semibold">Аудитория</th>
                      <th className="px-4 py-3 font-semibold">Корпус и этаж</th>
                      <th className="px-4 py-3 font-semibold">Ключ</th>
                      <th className="px-4 py-3 font-semibold">Держатель</th>
                      <th className="px-4 py-3 text-right font-semibold">Операции</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5D0C7]">
                    {filteredRooms.map((room) => {
                      const key = keyByRoomId.get(room.id);
                      const holder = key?.holderId ? userById.get(key.holderId) : undefined;
                      const inst = instById.get(room.institutionId);
                      const canAct =
                        key &&
                        currentUser.role !== 'technician' &&
                        (currentUser.role !== 'teacher' ||
                          key.status === 'available' ||
                          key.holderId === currentUser.id);
                      return (
                        <tr
                          key={room.id}
                          onClick={() => onSelectRoom(room)}
                          className="cursor-pointer transition-colors hover:bg-[#EAE7E1]/60"
                        >
                          <td className="px-4 py-3">
                            <span className="font-mono text-sm font-semibold text-[#1F487E]">
                              {room.number}
                            </span>{' '}
                            <span className="font-semibold text-[#1C2026]">{room.name}</span>
                          </td>
                          <td className="px-4 py-3 text-[#5C626B]">
                            {inst?.shortName} · {room.floor} эт.
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#1C2026]">
                            {key?.code || '—'}
                          </td>
                          <td className="px-4 py-3 text-[#1C2026]">
                            {holder ? holder.fullName : 'На вахте'}
                          </td>
                          <td
                            className="px-4 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {canAct && key && key.status === 'available' && (
                              <button
                                type="button"
                                onClick={() => onOpenKeyAction('issue', key)}
                                className="rounded bg-[#1F487E] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#193B68]"
                              >
                                {currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}
                              </button>
                            )}
                            {canAct && key && key.status !== 'available' && (
                              <button
                                type="button"
                                onClick={() => onOpenKeyAction('return', key)}
                                className="rounded border border-[#1E6B4B]/30 bg-[#EAF4EF] px-2.5 py-1 text-[11px] font-semibold text-[#1E6B4B] hover:bg-[#DCECE4]"
                              >
                                Принять
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Rail: Institutional Key Rack & Watch Log */}
        <div className="space-y-5 xl:col-span-4">
          <KeyRackBoard
            rooms={rooms}
            keys={keys}
            users={users}
            currentUser={currentUser}
            nowMs={nowMs}
            onOpenKeyAction={onOpenKeyAction}
            onSelectRoom={onSelectRoom}
          />

          <div className="overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
            <div className="flex items-center justify-between border-b border-[#D5D0C7] bg-[#EFECE6] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <ClipboardText weight="regular" className="h-4 w-4 text-[#1F487E]" />
                <h3 className="font-display text-sm font-bold text-[#1C2026]">
                  Журнал дежурной вахты
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#5C626B] tabular-nums">
                {recentEvents.length} посл.
              </span>
            </div>

            <div className="divide-y divide-[#D5D0C7]">
              {recentEvents.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#5C626B]">
                  Записей на вахте пока нет.
                </div>
              ) : (
                recentEvents.map((ev) => {
                  const room = ev.roomId ? roomById.get(ev.roomId) : undefined;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      disabled={!room}
                      onClick={() => room && onSelectRoom(room)}
                      className="block w-full px-4 py-2.5 text-left transition-colors hover:bg-[#EAE7E1]/60 disabled:cursor-default"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-semibold text-[#1C2026]">{ev.summary}</span>
                        <span className="shrink-0 font-mono text-[10px] text-[#5C626B] tabular-nums">
                          {formatRelativeMinutes(ev.createdAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#5C626B]">{ev.details}</div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
