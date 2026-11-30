import React from 'react';
import { ArrowUUpLeft, Key, WarningOctagon } from '@phosphor-icons/react';
import type { KeyAsset, Room, UserProfile } from '../../types/roomflow.ts';
import { formatCountdownClock, getInitials } from '../../utils/formatters.ts';
import type { KeyModalMode } from '../modals/KeyActionModal.tsx';

interface KeyRackBoardProps {
  rooms: Room[];
  keys: KeyAsset[];
  users: UserProfile[];
  currentUser: UserProfile;
  nowMs: number;
  onOpenKeyAction: (mode: KeyModalMode, keyAsset: KeyAsset) => void;
  onSelectRoom: (room: Room) => void;
}

export const KeyRackBoard: React.FC<KeyRackBoardProps> = ({
  rooms,
  keys,
  users,
  currentUser,
  nowMs,
  onOpenKeyAction,
  onSelectRoom,
}) => {
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const userById = new Map(users.map((u) => [u.id, u]));
  const onRackCount = keys.filter((k) => k.status === 'available').length;

  return (
    <div className="overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
      <div className="flex items-center justify-between border-b border-[#D5D0C7] bg-[#1E242B] px-4 py-2.5 text-[#F4F2ED]">
        <div>
          <h3 className="font-display text-sm font-bold leading-tight">
            Шкаф-ключница вахты
          </h3>
          <p className="text-[11px] text-[#A4ABB5]">
            Наличие комплектов и контроль возврата
          </p>
        </div>
        <span className="font-mono text-xs font-semibold text-[#C89B4B] tabular-nums">
          {onRackCount}/{keys.length} в наличии
        </span>
      </div>

      {/* Orderly Institutional Key Slots */}
      {keys.length === 0 ? (
        <div className="bg-[#EAE7E1] px-4 py-8 text-center text-xs text-[#5C626B]">
          Ячейки ключницы появятся автоматически после добавления первой аудитории.
        </div>
      ) : (
        <div className="grid max-h-[420px] grid-cols-2 gap-2 overflow-y-auto bg-[#EAE7E1] p-3">
          {keys.map((key) => {
            const room = roomById.get(key.roomId);
            const holder = key.holderId ? userById.get(key.holderId) : undefined;
            const isAvailable = key.status === 'available';
            const isOverdue = key.status === 'overdue';
            const countdown = key.expectedReturnAt
              ? formatCountdownClock(key.expectedReturnAt, nowMs)
              : null;

            const canOperate =
              currentUser.role !== 'technician' &&
              (currentUser.role !== 'teacher' ||
                key.status === 'available' ||
                key.holderId === currentUser.id);

            return (
              <div
                key={key.id}
                className={`flex flex-col justify-between rounded-md border p-2.5 text-xs transition-colors ${
                  isAvailable
                    ? 'border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026]'
                    : isOverdue
                      ? 'border-[#A82828]/50 bg-[#F9EAEA] text-[#1C2026]'
                      : 'border-[#9A6B21]/40 bg-[#F8F1E1] text-[#1C2026]'
                }`}
              >
                <div className="mb-2 flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => room && onSelectRoom(room)}
                    className="min-w-0 text-left hover:underline"
                  >
                    <div className="font-display text-base font-bold leading-none text-[#1C2026] tabular-nums">
                      {room?.number || key.code}
                    </div>
                    <div className="mt-1 font-mono text-[10px] font-medium text-[#5C626B]">
                      {key.code}
                    </div>
                  </button>

                  {isAvailable ? (
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#1E6B4B]/25 bg-[#EAF4EF] text-[#1E6B4B]"
                      title="Ключ в ячейке на вахте"
                    >
                      <Key weight="regular" className="h-3.5 w-3.5" />
                    </span>
                  ) : isOverdue ? (
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#A82828] text-white"
                      title="Просрочен возврат"
                    >
                      <WarningOctagon weight="regular" className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#1F487E] font-mono text-[10px] font-semibold text-white">
                      {holder ? getInitials(holder.fullName) : '—'}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1 border-t border-[#D5D0C7] pt-2">
                  {isAvailable ? (
                    <>
                      <span className="text-[10px] font-semibold text-[#1E6B4B]">В ячейке</span>
                      {canOperate && (
                        <button
                          type="button"
                          onClick={() => onOpenKeyAction('issue', key)}
                          className="rounded bg-[#1F487E] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#193B68]"
                        >
                          {currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <span
                        className={`truncate font-mono text-[10px] font-semibold tabular-nums ${
                          isOverdue ? 'text-[#A82828]' : 'text-[#9A6B21]'
                        }`}
                      >
                        {countdown ? countdown.text : holder?.fullName.split(' ')[0]}
                      </span>
                      {canOperate && (
                        <button
                          type="button"
                          onClick={() => onOpenKeyAction('return', key)}
                          className="inline-flex items-center gap-1 rounded border border-[#1E6B4B]/30 bg-[#EAF4EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1E6B4B] hover:bg-[#DCECE4]"
                          title="Принять возврат"
                        >
                          <ArrowUUpLeft weight="regular" className="h-2.5 w-2.5" />
                          Сдать
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-[#D5D0C7] bg-[#EFECE6] px-4 py-2 text-[11px] text-[#5C626B]">
        <span>Секция выдачи ключей</span>
        <span className="font-mono tabular-nums">{keys.length} ячеек</span>
      </div>
    </div>
  );
};
