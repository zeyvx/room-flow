import React from 'react';
import {
  ArrowUUpLeft,
  ArrowsLeftRight,
  Bell,
  ChalkboardTeacher,
  CheckCircle,
  DesktopTower,
  Flask,
  Hammer,
  Key,
  ProjectorScreenChart,
  WarningOctagon,
  Wrench,
} from '@phosphor-icons/react';
import type {
  DefectReport,
  KeyAsset,
  Room,
  RoomType,
  ScheduleSlot,
  UserProfile,
} from '../../types/roomflow.ts';
import { formatCountdownClock, getInitials } from '../../utils/formatters.ts';
import type { KeyModalMode } from '../modals/KeyActionModal.tsx';

interface FloorBlueprintProps {
  rooms: Room[];
  keys: KeyAsset[];
  users: UserProfile[];
  schedule: ScheduleSlot[];
  defects: DefectReport[];
  currentUser: UserProfile;
  nowMs: number;
  selectedRoomId: string | null;
  onSelectRoom: (room: Room) => void;
  onOpenKeyAction: (mode: KeyModalMode, keyAsset: KeyAsset) => void;
  onSendReminder: (room: Room, holder: UserProfile) => Promise<void>;
}

function getRoomTypeIcon(type: RoomType) {
  switch (type) {
    case 'Лекционная':
      return ProjectorScreenChart;
    case 'Компьютерный класс':
      return DesktopTower;
    case 'Лаборатория':
      return Flask;
    case 'Мастерская':
      return Hammer;
    default:
      return ChalkboardTeacher;
  }
}

export const FloorBlueprint: React.FC<FloorBlueprintProps> = ({
  rooms,
  keys,
  users,
  schedule,
  defects,
  currentUser,
  nowMs,
  selectedRoomId,
  onSelectRoom,
  onOpenKeyAction,
  onSendReminder,
}) => {
  const keyByRoomId = new Map(keys.map((k) => [k.roomId, k]));
  const userById = new Map(users.map((u) => [u.id, u]));

  const mid = Math.ceil(rooms.length / 2);
  const northWing = rooms.slice(0, mid);
  const southWing = rooms.slice(mid);

  const canManage = currentUser.role === 'super_admin' || currentUser.role === 'admin';

  const renderRoomTile = (room: Room) => {
    const key = keyByRoomId.get(room.id);
    const holder = key?.holderId ? userById.get(key.holderId) : undefined;
    const activeSlot = schedule.find(
      (s) => s.roomId === room.id && s.slotState === 'active',
    );
    const openDefect = defects.find(
      (d) => d.roomId === room.id && d.status !== 'resolved',
    );

    const isMaint = room.status === 'maintenance';
    const isOverdue = key?.status === 'overdue';
    const isAvailable = !isMaint && key?.status === 'available';
    const isSelected = selectedRoomId === room.id;
    const isWide = room.type === 'Лекционная' || room.type === 'Мастерская';
    const TypeIcon = getRoomTypeIcon(room.type);

    const countdown = key?.expectedReturnAt
      ? formatCountdownClock(key.expectedReturnAt, nowMs)
      : null;

    const canActOnKey =
      key &&
      currentUser.role !== 'technician' &&
      (currentUser.role !== 'teacher' ||
        key.status === 'available' ||
        key.holderId === currentUser.id);

    const activeProgress = activeSlot ? 64 : 0;

    const topStripeClass = isSelected
      ? 'bg-[#1F487E]'
      : isMaint || isOverdue
        ? 'bg-[#A82828]'
        : isAvailable
          ? 'bg-[#1E6B4B]'
          : 'bg-[#9A6B21]';

    return (
      <div
        key={room.id}
        onClick={() => onSelectRoom(room)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectRoom(room);
          }
        }}
        className={`flex cursor-pointer flex-col justify-between overflow-hidden rounded-md border text-left transition-colors ${
          isWide ? 'sm:col-span-2' : 'sm:col-span-1'
        } ${
          isSelected
            ? 'border-[#1F487E] bg-[#E9EFF7]'
            : isMaint || isOverdue
              ? 'border-[#A82828]/40 bg-[#F9EAEA]/70 hover:border-[#A82828]'
              : isAvailable
                ? 'border-[#D5D0C7] bg-[#F7F6F2] hover:border-[#1E6B4B]'
                : 'border-[#9A6B21]/40 bg-[#F8F1E1]/65 hover:border-[#9A6B21]'
        }`}
      >
        {/* Subtle 3px Architectural Status Rule */}
        <div className={`h-[3px] w-full ${topStripeClass}`} />

        <div className="flex flex-1 flex-col justify-between p-3.5">
          {/* Top Row: Room Number + Type + Key Code */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="rounded border border-[#D5D0C7] bg-[#EFECE6] px-2 py-0.5 font-display text-sm font-bold text-[#1C2026] tabular-nums">
                  {room.number}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C626B]">
                  <TypeIcon weight="regular" className="h-3.5 w-3.5 text-[#5C626B]" />
                  <span className="truncate">{room.type}</span>
                </span>
              </div>
              <div className="mt-1.5 truncate text-xs font-semibold text-[#1C2026]">
                {room.name}
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1">
              {key && (
                <span className="font-mono text-[11px] font-semibold text-[#5C626B]">
                  {key.code}
                </span>
              )}
              {openDefect && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A82828]"
                  title={openDefect.category}
                >
                  <Wrench weight="regular" className="h-3 w-3" />
                  АХЧ
                </span>
              )}
            </div>
          </div>

          {/* Middle Row: Holder & Active Lesson */}
          <div className="mt-3 space-y-2">
            {holder ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[10px] font-semibold text-white ${
                      isOverdue ? 'bg-[#A82828]' : 'bg-[#1F487E]'
                    }`}
                  >
                    {getInitials(holder.fullName)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#1C2026]">
                      {holder.fullName.split(' ').slice(0, 2).join(' ')}
                    </div>
                    <div className="truncate font-mono text-[10px] text-[#5C626B]">
                      {holder.telegramHandle}
                    </div>
                  </div>
                </div>

                {countdown && (
                  <span
                    className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                      isOverdue || countdown.isOverdue ? 'text-[#A82828]' : 'text-[#9A6B21]'
                    }`}
                  >
                    {countdown.text}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {isMaint ? (
                    <>
                      <Wrench weight="regular" className="h-3.5 w-3.5 text-[#A82828]" />
                      <span className="text-[#A82828]">На обслуживании</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle weight="regular" className="h-3.5 w-3.5 text-[#1E6B4B]" />
                      <span className="text-[#1E6B4B]">Ключ на вахте</span>
                    </>
                  )}
                </span>
                <span className="font-mono text-[11px] text-[#5C626B] tabular-nums">
                  {room.capacity} м.
                </span>
              </div>
            )}

            {activeSlot && (
              <div>
                <div className="flex items-center justify-between text-[11px] font-medium text-[#1F487E]">
                  <span className="truncate">{activeSlot.subject}</span>
                  <span className="shrink-0 font-mono tabular-nums">
                    {activeSlot.startTime}–{activeSlot.endTime}
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#D5D0C7]">
                  <div
                    className="h-full bg-[#1F487E] transition-all"
                    style={{ width: `${activeProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Quick Controls */}
          <div
            className="mt-3 flex items-center justify-between gap-2 border-t border-[#D5D0C7] pt-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[11px] font-medium text-[#5C626B]">
              {isMaint
                ? 'Ремонт'
                : isOverdue
                  ? 'Просрочка'
                  : isAvailable
                    ? 'Свободна'
                    : key?.status === 'transferred'
                      ? 'Передан'
                      : 'Занятие'}
            </span>

            <div className="flex items-center gap-1.5">
              {isOverdue && holder && canManage && (
                <button
                  type="button"
                  onClick={() => onSendReminder(room, holder)}
                  className="flex min-h-[26px] items-center gap-1 rounded border border-[#A82828]/40 bg-[#F7F6F2] px-2 text-[11px] font-semibold text-[#A82828] hover:bg-[#F9EAEA]"
                >
                  <Bell weight="regular" className="h-3 w-3" />
                  Напомнить
                </button>
              )}

              {canActOnKey && key && key.status === 'available' && !isMaint && (
                <button
                  type="button"
                  onClick={() => onOpenKeyAction('issue', key)}
                  className="flex min-h-[26px] items-center gap-1 rounded bg-[#1F487E] px-2.5 text-[11px] font-semibold text-white hover:bg-[#193B68]"
                >
                  <Key weight="regular" className="h-3 w-3" />
                  {currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}
                </button>
              )}

              {canActOnKey && key && key.status !== 'available' && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenKeyAction('transfer', key)}
                    className="flex min-h-[26px] items-center gap-1 rounded border border-[#D5D0C7] bg-[#F7F6F2] px-2 text-[11px] font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                    title="Передать коллеге"
                  >
                    <ArrowsLeftRight weight="regular" className="h-3 w-3 text-[#1F487E]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenKeyAction('return', key)}
                    className="flex min-h-[26px] items-center gap-1 rounded border border-[#1E6B4B]/30 bg-[#EAF4EF] px-2 text-[11px] font-semibold text-[#1E6B4B] hover:bg-[#DCECE4]"
                    title="Принять возврат"
                  >
                    <ArrowUUpLeft weight="regular" className="h-3 w-3" />
                    Сдать
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="blueprint-stone rounded-lg border border-[#D5D0C7] p-4 sm:p-5">
      {/* Blueprint Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#D5D0C7] pb-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#1C2026]">
            Поэтажный план аудиторного фонда
          </h3>
          <p className="text-xs text-[#5C626B]">
            Выберите аудиторию для просмотра карточки, расписания и операций с ключом
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#5C626B]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle weight="regular" className="h-3.5 w-3.5 text-[#1E6B4B]" />
            Свободна
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Key weight="regular" className="h-3.5 w-3.5 text-[#9A6B21]" />
            Выдан
          </span>
          <span className="inline-flex items-center gap-1.5">
            <WarningOctagon weight="regular" className="h-3.5 w-3.5 text-[#A82828]" />
            Просрочка / Ремонт
          </span>
        </div>
      </div>

      {/* North Wing */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {northWing.map((r) => renderRoomTile(r))}
      </div>

      {/* Central Corridor */}
      {southWing.length > 0 && (
        <div className="my-4 flex items-center justify-between rounded border border-dashed border-[#B8B2A6] bg-[#EAE7E1]/80 px-4 py-2 font-mono text-[11px] text-[#5C626B]">
          <span>Лестница 1 · Пост вахты</span>
          <span>Центральная галерея корпуса</span>
          <span>Запасной выход</span>
        </div>
      )}

      {/* South Wing */}
      {southWing.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {southWing.map((r) => renderRoomTile(r))}
        </div>
      )}
    </div>
  );
};
