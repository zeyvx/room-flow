import React, { useMemo, useState } from 'react';
import {
  ArrowUUpLeft,
  ArrowsLeftRight,
  Bell,
  CheckCircle,
  Key,
  MagnifyingGlass,
  WarningOctagon,
} from '@phosphor-icons/react';
import type { Institution, KeyAsset, KeyStatus, Room, UserProfile } from '../../types/roomflow.ts';
import {
  KEY_STATUS_LABELS,
  formatDateTime,
  formatShortTime,
} from '../../utils/formatters.ts';
import type { KeyModalMode } from '../modals/KeyActionModal.tsx';

interface KeysConsoleViewProps {
  institutions: Institution[];
  rooms: Room[];
  keys: KeyAsset[];
  users: UserProfile[];
  currentUser: UserProfile;
  onOpenKeyAction: (mode: KeyModalMode, keyAsset: KeyAsset) => void;
  onFlagOverdue: (keyId: string) => Promise<void>;
  onSendReminder: (room: Room, holder: UserProfile) => Promise<void>;
}

export const KeysConsoleView: React.FC<KeysConsoleViewProps> = ({
  institutions,
  rooms,
  keys,
  users,
  currentUser,
  onOpenKeyAction,
  onFlagOverdue,
  onSendReminder,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | KeyStatus>('all');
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'Все ключи' },
              { id: 'available', label: 'На вахте' },
              { id: 'issued', label: 'Выданы' },
              { id: 'transferred', label: 'Переданы' },
              { id: 'overdue', label: 'Просрочены' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[32px] rounded px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-[#1E242B] text-white'
                  : 'text-[#5C626B] hover:bg-[#EAE7E1] hover:text-[#1C2026]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <MagnifyingGlass
            weight="regular"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B857A]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Код ключа, аудитория, держатель..."
            className="min-h-[34px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 pr-3 pl-9 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D5D0C7] bg-[#EFECE6] text-[#5C626B]">
                <th className="px-4 py-3 font-semibold">Код ключа</th>
                <th className="px-4 py-3 font-semibold">Аудитория и корпус</th>
                <th className="px-4 py-3 font-semibold">Статус</th>
                <th className="px-4 py-3 font-semibold">Держатель</th>
                <th className="px-4 py-3 font-semibold">Выдан / Срок возврата</th>
                <th className="px-4 py-3 text-right font-semibold">Операции</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5D0C7]">
              {filteredKeys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#5C626B]">
                    {keys.length === 0
                      ? 'В реестре пока нет ни одного ключа. Добавьте аудиторию, чтобы выпустить первый ключ.'
                      : 'По выбранным фильтрам ключи не найдены.'}
                  </td>
                </tr>
              ) : (
                filteredKeys.map((key) => {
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

                  return (
                    <tr key={key.id} className="transition-colors hover:bg-[#EAE7E1]/50">
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-mono font-semibold text-[#1F487E]">{key.code}</div>
                        <div className="mt-0.5 text-[11px] text-[#5C626B]">{key.label}</div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-[#1C2026]">
                          Ауд. <span className="font-mono text-[#1F487E]">{room?.number}</span> · {room?.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#5C626B]">
                          {inst?.shortName} · {room?.building}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          {key.status === 'available' && (
                            <>
                              <CheckCircle weight="regular" className="h-3.5 w-3.5 text-[#1E6B4B]" />
                              <span className="text-[#1E6B4B]">{KEY_STATUS_LABELS[key.status]}</span>
                            </>
                          )}
                          {(key.status === 'issued' || key.status === 'transferred') && (
                            <>
                              <Key weight="regular" className="h-3.5 w-3.5 text-[#9A6B21]" />
                              <span className="text-[#9A6B21]">{KEY_STATUS_LABELS[key.status]}</span>
                            </>
                          )}
                          {key.status === 'overdue' && (
                            <>
                              <WarningOctagon weight="regular" className="h-3.5 w-3.5 text-[#A82828]" />
                              <span className="text-[#A82828]">{KEY_STATUS_LABELS[key.status]}</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        {holder ? (
                          <div>
                            <div className="font-semibold text-[#1C2026]">{holder.fullName}</div>
                            <div className="mt-0.5 font-mono text-[11px] text-[#5C626B]">
                              {holder.telegramHandle}
                              {prevHolder && (
                                <span className="font-sans text-[#8B857A]">
                                  {' '}
                                  · от {prevHolder.fullName}
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#8B857A]">На вахте</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top font-mono text-[#1C2026] tabular-nums whitespace-nowrap">
                        {key.status === 'available' ? (
                          <span className="text-[#8B857A]">
                            Сдан {formatShortTime(key.lastReturnedAt)}
                          </span>
                        ) : (
                          <div>
                            <div>Выдан: {formatShortTime(key.issuedAt)}</div>
                            <div
                              className={
                                key.status === 'overdue' ? 'font-semibold text-[#A82828]' : 'text-[#5C626B]'
                              }
                            >
                              Срок: {formatDateTime(key.expectedReturnAt)}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canOperate && key.status === 'available' && (
                            <button
                              type="button"
                              onClick={() => onOpenKeyAction('issue', key)}
                              className="min-h-[30px] rounded bg-[#1F487E] px-3 py-1 font-semibold text-white hover:bg-[#193B68]"
                            >
                              {currentUser.role === 'teacher' ? 'Взять' : 'Выдать'}
                            </button>
                          )}
                          {canOperate && key.status !== 'available' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenKeyAction('transfer', key)}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded border border-[#B8B2A6] bg-[#F7F6F2] px-2.5 py-1 font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                              >
                                <ArrowsLeftRight weight="regular" className="h-3 w-3 text-[#1F487E]" />
                                Передать
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenKeyAction('return', key)}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded border border-[#1E6B4B]/30 bg-[#EAF4EF] px-2.5 py-1 font-semibold text-[#1E6B4B] hover:bg-[#DCECE4]"
                              >
                                <ArrowUUpLeft weight="regular" className="h-3 w-3" />
                                Возврат
                              </button>
                            </>
                          )}
                          {isAdmin &&
                            (key.status === 'issued' || key.status === 'transferred') && (
                              <button
                                type="button"
                                onClick={() => onFlagOverdue(key.id)}
                                className="min-h-[30px] rounded border border-[#A82828]/40 bg-[#F9EAEA] px-2.5 py-1 font-semibold text-[#A82828] hover:bg-[#F4DADA]"
                                title="Отметить просрочку"
                              >
                                Просрочен
                              </button>
                            )}
                          {isAdmin && key.status === 'overdue' && holder && room && (
                            <button
                              type="button"
                              onClick={() => onSendReminder(room, holder)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded border border-[#9A6B21]/40 bg-[#F8F1E1] px-2.5 py-1 font-semibold text-[#9A6B21] hover:bg-[#F2E5C7]"
                            >
                              <Bell weight="regular" className="h-3 w-3" />
                              Напомнить
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
