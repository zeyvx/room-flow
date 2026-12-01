import { html } from '/vendor/react-runtime.js';
import { ArrowUUpLeft, Key, WarningOctagon } from '../Icons.js';
import { formatCountdownClock, getInitials } from '../../utils/formatters.js';

export const KeyRackBoard = ({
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

  return html`
    <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-sm font-bold text-[#0F172A]">
            Шкаф-ключница вахты
          </h3>
          <p className="truncate text-[11px] text-[#64748B]">
            Наличие комплектов и возврат
          </p>
        </div>
        <span className="shrink-0 font-mono text-xs font-bold text-[#1D4ED8] tabular-nums">
          ${onRackCount}/${keys.length} на вахте
        </span>
      </div>

      ${keys.length === 0
        ? html`
            <div className="bg-[#F8FAFC] px-4 py-8 text-center text-xs text-[#64748B]">
              Ячейки ключницы появятся автоматически после добавления первой аудитории.
            </div>
          `
        : html`
            <div className="grid max-h-[420px] grid-cols-2 gap-2.5 overflow-y-auto bg-[#F8FAFC] p-3">
              ${keys.map((key) => {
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

                return html`
                  <div
                    key=${key.id}
                    className=${`flex flex-col justify-between rounded-xl border p-3 text-xs transition-colors ${
                      isAvailable
                        ? 'border-[#E2E8F0] bg-white text-[#0F172A]'
                        : isOverdue
                          ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#0F172A]'
                          : 'border-[#FDE68A] bg-[#FFFBEB] text-[#0F172A]'
                    }`}
                  >
                    <div className="mb-2.5 flex items-start justify-between gap-1.5">
                      <button
                        type="button"
                        onClick=${() => room && onSelectRoom(room)}
                        className="min-w-0 text-left hover:underline"
                      >
                        <div className="font-display text-base font-extrabold leading-none text-[#0F172A] tabular-nums">
                          ${room?.number || key.code}
                        </div>
                        <div className="mt-1 truncate font-mono text-[10px] font-medium text-[#64748B]">
                          ${key.code}
                        </div>
                      </button>

                      ${isAvailable
                        ? html`
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]"
                              title="Ключ в ячейке на вахте"
                            >
                              <${Key} weight="regular" className="h-3.5 w-3.5" />
                            </span>
                          `
                        : isOverdue
                          ? html`
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#BE123C] text-white"
                                title="Просрочен возврат"
                              >
                                <${WarningOctagon} weight="regular" className="h-3.5 w-3.5" />
                              </span>
                            `
                          : html`
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] font-mono text-[10px] font-bold text-white">
                                ${holder ? getInitials(holder.fullName) : '—'}
                              </span>
                            `}
                    </div>

                    <div className="flex items-center justify-between gap-1.5 border-t border-[#E2E8F0]/80 pt-2">
                      ${isAvailable
                        ? html`
                            <>
                              <span className="truncate text-[10px] font-semibold text-[#0F766E]">
                                В ячейке
                              </span>
                              ${canOperate &&
                              html`
                                <button
                                  type="button"
                                  onClick=${() => onOpenKeyAction('issue', key)}
                                  className="shrink-0 rounded-lg bg-[#1D4ED8] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#1E40AF]"
                                >
                                  ${currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}
                                </button>
                              `}
                            </>
                          `
                        : html`
                            <>
                              <span
                                className=${`min-w-0 truncate font-mono text-[10px] font-bold tabular-nums ${
                                  isOverdue ? 'text-[#BE123C]' : 'text-[#B45309]'
                                }`}
                              >
                                ${countdown ? countdown.text : holder?.fullName.split(' ')[0]}
                              </span>
                              ${canOperate &&
                              html`
                                <button
                                  type="button"
                                  onClick=${() => onOpenKeyAction('return', key)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#ECFDF5] px-2 py-1 text-[10px] font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
                                  title="Принять возврат"
                                >
                                  <${ArrowUUpLeft} weight="regular" className="h-3 w-3 shrink-0" />
                                  <span>Сдать</span>
                                </button>
                              `}
                            </>
                          `}
                    </div>
                  </div>
                `;
              })}
            </div>
          `}

      <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-2 text-[11px] text-[#64748B]">
        <span>Ячейки дежурной вахты</span>
        <span className="font-mono tabular-nums">${keys.length} шт.</span>
      </div>
    </div>
  `;
};
