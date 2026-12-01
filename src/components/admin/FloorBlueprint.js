import { html } from '/vendor/react-runtime.js';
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
} from '../Icons.js';
import { formatCountdownClock, getInitials } from '../../utils/formatters.js';

function getRoomTypeIcon(type) {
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

export const FloorBlueprint = ({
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

  const renderRoomTile = (room) => {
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

    const cardTone = isSelected
      ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-2 ring-[#1D4ED8]/15'
      : isMaint || isOverdue
        ? 'border-[#FECDD3] bg-[#FFF1F2]/75 hover:border-[#BE123C]/50'
        : isAvailable
          ? 'border-[#E2E8F0] bg-white hover:border-[#0F766E]/50'
          : 'border-[#FDE68A] bg-[#FFFBEB]/80 hover:border-[#B45309]/50';

    const dotColor = isSelected
      ? 'bg-[#1D4ED8]'
      : isMaint || isOverdue
        ? 'bg-[#BE123C]'
        : isAvailable
          ? 'bg-[#0F766E]'
          : 'bg-[#B45309]';

    return html`
      <div
        key=${room.id}
        onClick=${() => onSelectRoom(room)}
        role="button"
        tabIndex=${0}
        onKeyDown=${(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectRoom(room);
          }
        }}
        className=${`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
          isWide ? 'sm:col-span-2' : 'sm:col-span-1'
        } ${cardTone}`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className=${`h-2 w-2 shrink-0 rounded-full ${dotColor}`} aria-hidden="true"></span>
                <span className="font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                  ${room.number}
                </span>
                <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-medium text-[#64748B]">
                  <${TypeIcon} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                  <span className="truncate">${room.type}</span>
                </span>
              </div>
              <div className="mt-1.5 truncate font-display text-xs font-bold text-[#0F172A]">
                ${room.name}
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1">
              ${key &&
              html`
                <span className="font-mono text-[11px] font-semibold text-[#64748B]">
                  ${key.code}
                </span>
              `}
              ${openDefect &&
              html`
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BE123C]"
                  title=${openDefect.category}
                >
                  <${Wrench} weight="regular" className="h-3 w-3 shrink-0" />
                  АХЧ
                </span>
              `}
            </div>
          </div>

          <div className="mt-3 space-y-2">
            ${holder
              ? html`
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div
                        className=${`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-white ${
                          isOverdue ? 'bg-[#BE123C]' : 'bg-[#1D4ED8]'
                        }`}
                      >
                        ${getInitials(holder.fullName)}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#0F172A]">
                          ${holder.fullName.split(' ').slice(0, 2).join(' ')}
                        </div>
                        <div className="truncate font-mono text-[10px] text-[#64748B]">
                          ${holder.telegramHandle}
                        </div>
                      </div>
                    </div>

                    ${countdown &&
                    html`
                      <span
                        className=${`shrink-0 font-mono text-xs font-bold tabular-nums ${
                          isOverdue || countdown.isOverdue ? 'text-[#BE123C]' : 'text-[#B45309]'
                        }`}
                      >
                        ${countdown.text}
                      </span>
                    `}
                  </div>
                `
              : html`
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                      ${isMaint
                        ? html`
                            <>
                              <${Wrench} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#BE123C]" />
                              <span className="truncate text-[#BE123C]">На обслуживании</span>
                            </>
                          `
                        : html`
                            <>
                              <${CheckCircle} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                              <span className="truncate text-[#0F766E]">Ключ на вахте</span>
                            </>
                          `}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#64748B] tabular-nums">
                      ${room.capacity} м.
                    </span>
                  </div>
                `}

            ${activeSlot &&
            html`
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#1D4ED8]">
                  <span className="truncate">${activeSlot.subject}</span>
                  <span className="shrink-0 font-mono tabular-nums">
                    ${activeSlot.startTime}–${activeSlot.endTime}
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className="h-full rounded-full bg-[#1D4ED8] transition-all"
                    style=${{ width: `${activeProgress}%` }}
                  ></div>
                </div>
              </div>
            `}
          </div>
        </div>

        <div
          className="mt-3 flex items-center justify-between gap-2 border-t border-[#E2E8F0]/80 pt-2.5"
          onClick=${(e) => e.stopPropagation()}
        >
          <span className="text-[11px] font-medium text-[#64748B]">
            ${isMaint
              ? 'Ремонт'
              : isOverdue
                ? 'Просрочка'
                : isAvailable
                  ? 'Свободна'
                  : key?.status === 'transferred'
                    ? 'Передан'
                    : 'Занятие'}
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            ${isOverdue &&
            holder &&
            canManage &&
            html`
              <button
                type="button"
                onClick=${() => onSendReminder(room, holder)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#FECDD3] bg-white px-2.5 text-[11px] font-semibold text-[#BE123C] hover:bg-[#FFF1F2]"
              >
                <${Bell} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                <span>Напомнить</span>
              </button>
            `}

            ${canActOnKey &&
            key &&
            key.status === 'available' &&
            !isMaint &&
            html`
              <button
                type="button"
                onClick=${() => onOpenKeyAction('issue', key)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#1D4ED8] px-3 text-[11px] font-semibold text-white hover:bg-[#1E40AF]"
              >
                <${Key} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                <span>${currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}</span>
              </button>
            `}

            ${canActOnKey &&
            key &&
            key.status !== 'available' &&
            html`
              <>
                <button
                  type="button"
                  onClick=${() => onOpenKeyAction('transfer', key)}
                  className="inline-flex min-h-[32px] items-center justify-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                  title="Передать коллеге"
                  aria-label="Передать ключ"
                >
                  <${ArrowsLeftRight} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                </button>
                <button
                  type="button"
                  onClick=${() => onOpenKeyAction('return', key)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#ECFDF5] px-2.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
                  title="Принять возврат"
                >
                  <${ArrowUUpLeft} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                  <span>Сдать</span>
                </button>
              </>
            `}
          </div>
        </div>
      </div>
    `;
  };

  return html`
    <div className="blueprint-grid rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-5">
      <div className="mb-4 flex flex-col gap-2.5 border-b border-[#E2E8F0] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            Поэтажный план аудиторий
          </h3>
          <p className="text-xs text-[#64748B]">
            Нажмите на карточку для подробной информации или выдачи ключа
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <${CheckCircle} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
            Свободна
          </span>
          <span className="inline-flex items-center gap-1.5">
            <${Key} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
            Выдан
          </span>
          <span className="inline-flex items-center gap-1.5">
            <${WarningOctagon} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#BE123C]" />
            Просрочка / Ремонт
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        ${northWing.map((r) => renderRoomTile(r))}
      </div>

      ${southWing.length > 0 &&
      html`
        <div className="my-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 px-4 py-2 font-mono text-[11px] text-[#64748B]">
          <span>Пост вахты</span>
          <span>Центральный коридор корпуса</span>
          <span>Лестница · Выход</span>
        </div>
      `}

      ${southWing.length > 0 &&
      html`
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          ${southWing.map((r) => renderRoomTile(r))}
        </div>
      `}
    </div>
  `;
};
