import { html, useMemo, useState } from '/vendor/react-runtime.js';
import {
  ArrowUUpLeft,
  ArrowsLeftRight,
  Bell,
  CheckCircle,
  Key,
  MagnifyingGlass,
  WarningOctagon,
} from '../Icons.js';
import {
  KEY_STATUS_LABELS,
  formatDateTime,
  formatShortTime,
} from '../../utils/formatters.js';

export const KeysConsoleView = ({
  institutions,
  rooms,
  keys,
  users,
  currentUser,
  onOpenKeyAction,
  onFlagOverdue,
  onSendReminder,
}) => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const instById = useMemo(() => new Map(institutions.map((i) => [i.id, i])), [institutions]);

  const filteredKeys = useMemo(() => {
    const q = search.trim().toLowerCase();
    return keys.filter((k) => {
      if (statusFilter !== 'all' && k.status !== statusFilter) return false;
      if (q) {
        const room = roomById.get(k.roomId);
        const holder = k.holderId ? userById.get(k.holderId) : undefined;
        const hay = [k.code, k.label, room?.number || '', room?.name || '', holder?.fullName || '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [keys, statusFilter, search, roomById, userById]);

  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'admin';

  return html`
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
          ${[
            { id: 'all', label: 'Все ключи' },
            { id: 'available', label: 'На вахте' },
            { id: 'issued', label: 'Выданы' },
            { id: 'transferred', label: 'Переданы' },
            { id: 'overdue', label: 'Просрочены' },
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

        <div className="relative w-full sm:w-72">
          <${MagnifyingGlass}
            weight="regular"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
          />
          <input
            type="search"
            value=${search}
            onChange=${(e) => setSearch(e.target.value)}
            placeholder="Код ключа, аудитория, ФИО..."
            className="min-h-[40px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      ${filteredKeys.length === 0
        ? html`
            <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-sm text-[#64748B]">
              ${keys.length === 0
                ? 'В реестре пока нет ни одного ключа. Добавьте аудиторию, чтобы выпустить первый ключ.'
                : 'По выбранным фильтрам ключи не найдены.'}
            </div>
          `
        : html`
            <>
              <div className="space-y-3 md:hidden">
                ${filteredKeys.map((key) => {
                  const room = roomById.get(key.roomId);
                  const inst = instById.get(key.institutionId);
                  const holder = key.holderId ? userById.get(key.holderId) : undefined;
                  const prevHolder = key.previousHolderId
                    ? userById.get(key.previousHolderId)
                    : undefined;
                  const canOperate =
                    currentUser.role !== 'technician' &&
                    (currentUser.role !== 'teacher' ||
                      key.status === 'available' ||
                      key.holderId === currentUser.id);

                  return html`
                    <div
                      key=${key.id}
                      className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#1D4ED8]">
                              ${key.code}
                            </span>
                            <span className="text-xs text-[#64748B]">·</span>
                            <span className="truncate font-display text-sm font-bold text-[#0F172A]">
                              Ауд. ${room?.number} — ${room?.name}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-[#64748B]">
                            ${inst?.shortName} · ${room?.building}
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
                          ${key.status === 'available' &&
                          html`
                            <>
                              <${CheckCircle} weight="regular" className="h-4 w-4 shrink-0 text-[#0F766E]" />
                              <span className="text-[#0F766E]">${KEY_STATUS_LABELS[key.status]}</span>
                            </>
                          `}
                          ${(key.status === 'issued' || key.status === 'transferred') &&
                          html`
                            <>
                              <${Key} weight="regular" className="h-4 w-4 shrink-0 text-[#B45309]" />
                              <span className="text-[#B45309]">${KEY_STATUS_LABELS[key.status]}</span>
                            </>
                          `}
                          ${key.status === 'overdue' &&
                          html`
                            <>
                              <${WarningOctagon} weight="regular" className="h-4 w-4 shrink-0 text-[#BE123C]" />
                              <span className="text-[#BE123C]">${KEY_STATUS_LABELS[key.status]}</span>
                            </>
                          `}
                        </span>
                      </div>

                      <div className="mt-3 rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-xs">
                        ${holder
                          ? html`
                              <div>
                                <div className="font-semibold text-[#0F172A]">${holder.fullName}</div>
                                <div className="mt-0.5 text-[11px] text-[#64748B]">
                                  <span className="font-mono">${holder.telegramHandle}</span>
                                  ${prevHolder && html`<span> · от ${prevHolder.fullName}</span>`}
                                </div>
                                <div className="mt-1 font-mono text-[11px] text-[#64748B] tabular-nums">
                                  Выдан: ${formatShortTime(key.issuedAt)} · Срок: ${formatDateTime(key.expectedReturnAt)}
                                </div>
                              </div>
                            `
                          : html`
                              <div className="text-[#64748B]">
                                На вахте · Сдан ${formatShortTime(key.lastReturnedAt)}
                              </div>
                            `}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        ${canOperate &&
                        key.status === 'available' &&
                        html`
                          <button
                            type="button"
                            onClick=${() => onOpenKeyAction('issue', key)}
                            className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 text-xs font-semibold text-white"
                          >
                            <${Key} weight="regular" className="h-4 w-4 shrink-0" />
                            <span>${currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}</span>
                          </button>
                        `}
                        ${canOperate &&
                        key.status !== 'available' &&
                        html`
                          <>
                            <button
                              type="button"
                              onClick=${() => onOpenKeyAction('transfer', key)}
                              className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A]"
                            >
                              <${ArrowsLeftRight} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                              <span>Передать</span>
                            </button>
                            <button
                              type="button"
                              onClick=${() => onOpenKeyAction('return', key)}
                              className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3 text-xs font-semibold text-[#0F766E]"
                            >
                              <${ArrowUUpLeft} weight="regular" className="h-4 w-4 shrink-0" />
                              <span>Возврат</span>
                            </button>
                          </>
                        `}
                        ${isAdmin &&
                        (key.status === 'issued' || key.status === 'transferred') &&
                        html`
                          <button
                            type="button"
                            onClick=${() => onFlagOverdue(key.id)}
                            className="flex min-h-[42px] items-center justify-center rounded-xl bg-[#FFF1F2] px-3 text-xs font-semibold text-[#BE123C]"
                          >
                            Просрочен
                          </button>
                        `}
                        ${isAdmin &&
                        key.status === 'overdue' &&
                        holder &&
                        room &&
                        html`
                          <button
                            type="button"
                            onClick=${() => onSendReminder(room, holder)}
                            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#FFFBEB] px-3 text-xs font-semibold text-[#B45309]"
                          >
                            <${Bell} weight="regular" className="h-4 w-4 shrink-0" />
                            <span>Напомнить</span>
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
                        <th className="px-4 py-3.5 font-semibold">Код ключа</th>
                        <th className="px-4 py-3.5 font-semibold">Аудитория и корпус</th>
                        <th className="px-4 py-3.5 font-semibold">Статус</th>
                        <th className="px-4 py-3.5 font-semibold">Держатель</th>
                        <th className="px-4 py-3.5 font-semibold">Выдан / Срок возврата</th>
                        <th className="px-4 py-3.5 text-right font-semibold">Операции</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      ${filteredKeys.map((key) => {
                        const room = roomById.get(key.roomId);
                        const inst = instById.get(key.institutionId);
                        const holder = key.holderId ? userById.get(key.holderId) : undefined;
                        const prevHolder = key.previousHolderId
                          ? userById.get(key.previousHolderId)
                          : undefined;

                        const canOperate =
                          currentUser.role !== 'technician' &&
                          (currentUser.role !== 'teacher' ||
                            key.status === 'available' ||
                            key.holderId === currentUser.id);

                        return html`
                          <tr key=${key.id} className="transition-colors hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3.5 align-top">
                              <div className="font-mono font-bold text-[#1D4ED8]">${key.code}</div>
                              <div className="mt-0.5 text-[11px] text-[#64748B]">${key.label}</div>
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <div className="font-semibold text-[#0F172A]">
                                Ауд. <span className="font-mono text-[#1D4ED8]">${room?.number}</span> ·{' '}
                                ${room?.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#64748B]">
                                ${inst?.shortName} · ${room?.building}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-top whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                ${key.status === 'available' &&
                                html`
                                  <>
                                    <${CheckCircle} weight="regular" className="h-4 w-4 shrink-0 text-[#0F766E]" />
                                    <span className="text-[#0F766E]">${KEY_STATUS_LABELS[key.status]}</span>
                                  </>
                                `}
                                ${(key.status === 'issued' || key.status === 'transferred') &&
                                html`
                                  <>
                                    <${Key} weight="regular" className="h-4 w-4 shrink-0 text-[#B45309]" />
                                    <span className="text-[#B45309]">${KEY_STATUS_LABELS[key.status]}</span>
                                  </>
                                `}
                                ${key.status === 'overdue' &&
                                html`
                                  <>
                                    <${WarningOctagon} weight="regular" className="h-4 w-4 shrink-0 text-[#BE123C]" />
                                    <span className="text-[#BE123C]">${KEY_STATUS_LABELS[key.status]}</span>
                                  </>
                                `}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              ${holder
                                ? html`
                                    <div>
                                      <div className="font-semibold text-[#0F172A]">${holder.fullName}</div>
                                      <div className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                                        ${holder.telegramHandle}
                                        ${prevHolder &&
                                        html`
                                          <span className="font-sans text-[#94A3B8]">
                                            {' '}· от ${prevHolder.fullName}
                                          </span>
                                        `}
                                      </div>
                                    </div>
                                  `
                                : html`<span className="text-[#94A3B8]">На вахте</span>`}
                            </td>
                            <td className="px-4 py-3.5 align-top font-mono text-[#0F172A] tabular-nums whitespace-nowrap">
                              ${key.status === 'available'
                                ? html`
                                    <span className="text-[#94A3B8]">
                                      Сдан ${formatShortTime(key.lastReturnedAt)}
                                    </span>
                                  `
                                : html`
                                    <div>
                                      <div>Выдан: ${formatShortTime(key.issuedAt)}</div>
                                      <div
                                        className=${key.status === 'overdue'
                                          ? 'font-semibold text-[#BE123C]'
                                          : 'text-[#64748B]'}
                                      >
                                        Срок: ${formatDateTime(key.expectedReturnAt)}
                                      </div>
                                    </div>
                                  `}
                            </td>
                            <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                ${canOperate &&
                                key.status === 'available' &&
                                html`
                                  <button
                                    type="button"
                                    onClick=${() => onOpenKeyAction('issue', key)}
                                    className="min-h-[32px] rounded-lg bg-[#1D4ED8] px-3 py-1 font-semibold text-white hover:bg-[#1E40AF]"
                                  >
                                    ${currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}
                                  </button>
                                `}
                                ${canOperate &&
                                key.status !== 'available' &&
                                html`
                                  <>
                                    <button
                                      type="button"
                                      onClick=${() => onOpenKeyAction('transfer', key)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                                    >
                                      <${ArrowsLeftRight} weight="regular" className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                                      <span>Передать</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick=${() => onOpenKeyAction('return', key)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#ECFDF5] px-2.5 py-1 font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
                                    >
                                      <${ArrowUUpLeft} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                      <span>Возврат</span>
                                    </button>
                                  </>
                                `}
                                ${isAdmin &&
                                (key.status === 'issued' || key.status === 'transferred') &&
                                html`
                                  <button
                                    type="button"
                                    onClick=${() => onFlagOverdue(key.id)}
                                    className="min-h-[32px] rounded-lg bg-[#FFF1F2] px-2.5 py-1 font-semibold text-[#BE123C] hover:bg-[#FFE4E6]"
                                    title="Отметить просрочку"
                                  >
                                    Просрочен
                                  </button>
                                `}
                                ${isAdmin &&
                                key.status === 'overdue' &&
                                holder &&
                                room &&
                                html`
                                  <button
                                    type="button"
                                    onClick=${() => onSendReminder(room, holder)}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#FFFBEB] px-2.5 py-1 font-semibold text-[#B45309] hover:bg-[#FEF3C7]"
                                  >
                                    <${Bell} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                    <span>Напомнить</span>
                                  </button>
                                `}
                              </div>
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
  `;
};
