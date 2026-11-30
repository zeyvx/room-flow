import React, { useMemo, useState } from 'react';
import { BellRinging, CalendarPlus, Key, Trash, X } from '@phosphor-icons/react';
import type {
  Institution,
  KeyAsset,
  Room,
  ScheduleSlot,
  UserProfile,
} from '../../types/roomflow.ts';
import type { KeyModalMode } from '../modals/KeyActionModal.tsx';

interface ScheduleViewProps {
  institutions: Institution[];
  selectedInstitutionId: string;
  rooms: Room[];
  keys: KeyAsset[];
  users: UserProfile[];
  schedule: ScheduleSlot[];
  currentUser: UserProfile;
  onCreateSlot: (payload: {
    institutionId: string;
    roomId: string;
    teacherId: string;
    startTime: string;
    endTime: string;
    subject: string;
    groupName: string;
    slotState: 'completed' | 'active' | 'upcoming';
  }) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  onOpenKeyAction: (mode: KeyModalMode, keyAsset: KeyAsset) => void;
  onSendReminder: (room: Room, holder: UserProfile) => Promise<void>;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  institutions,
  selectedInstitutionId,
  rooms,
  keys,
  users,
  schedule,
  currentUser,
  onCreateSlot,
  onDeleteSlot,
  onOpenKeyAction,
  onSendReminder,
}) => {
  const [stateFilter, setStateFilter] = useState<'all' | 'active' | 'upcoming' | 'completed'>('all');
  const [showAdd, setShowAdd] = useState(false);

  const defaultInstId =
    selectedInstitutionId !== 'all' ? selectedInstitutionId : institutions[0]?.id || '';
  const [instId, setInstId] = useState(defaultInstId);
  const instRooms = useMemo(
    () => rooms.filter((r) => r.institutionId === instId),
    [rooms, instId],
  );
  const [roomId, setRoomId] = useState(instRooms[0]?.id || rooms[0]?.id || '');
  const teachers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.active && (u.role === 'teacher' || u.role === 'admin' || u.role === 'super_admin'),
      ),
    [users],
  );
  const [teacherId, setTeacherId] = useState(teachers[0]?.id || '');
  const [startTime, setStartTime] = useState('15:45');
  const [endTime, setEndTime] = useState('17:15');
  const [subject, setSubject] = useState('');
  const [groupName, setGroupName] = useState('');
  const [slotState, setSlotState] = useState<'completed' | 'active' | 'upcoming'>('upcoming');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const keyByRoomId = useMemo(() => new Map(keys.map((k) => [k.roomId, k])), [keys]);

  const sortedSchedule = useMemo(() => {
    return schedule
      .filter((s) => stateFilter === 'all' || s.slotState === stateFilter)
      .slice()
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [schedule, stateFilter]);

  const canManage = currentUser.role === 'super_admin' || currentUser.role === 'admin';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const targetRoom = rooms.find((r) => r.id === roomId) || instRooms[0];
      if (!targetRoom) throw new Error('Выберите аудиторию');
      await onCreateSlot({
        institutionId: targetRoom.institutionId,
        roomId: targetRoom.id,
        teacherId,
        startTime,
        endTime,
        subject,
        groupName,
        slotState,
      });
      setSubject('');
      setGroupName('');
      setShowAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить занятие');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'Все занятия' },
              { id: 'active', label: 'Идут сейчас' },
              { id: 'upcoming', label: 'Запланированы' },
              { id: 'completed', label: 'Завершены' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStateFilter(t.id)}
              className={`min-h-[32px] rounded px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                stateFilter === t.id
                  ? 'bg-[#1E242B] text-white'
                  : 'text-[#5C626B] hover:bg-[#EAE7E1] hover:text-[#1C2026]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              const effectiveInst =
                selectedInstitutionId !== 'all'
                  ? selectedInstitutionId
                  : institutions[0]?.id || '';
              setInstId(effectiveInst);
              const firstRoom = rooms.find((r) => r.institutionId === effectiveInst) || rooms[0];
              setRoomId(firstRoom?.id || '');
              setTeacherId((prev) => prev || teachers[0]?.id || '');
              setShowAdd(true);
            }}
            className="flex min-h-[34px] items-center gap-2 rounded-md bg-[#1F487E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68] whitespace-nowrap shrink-0"
          >
            <CalendarPlus weight="regular" className="h-4 w-4" />
            Добавить занятие
          </button>
        )}
      </div>

      {sortedSchedule.length === 0 ? (
        <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-6 py-12 text-center text-sm text-[#5C626B]">
          По выбранному фильтру занятий в расписании нет.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {sortedSchedule.map((slot) => {
            const room = roomById.get(slot.roomId);
            const teacher = userById.get(slot.teacherId);
            const key = keyByRoomId.get(slot.roomId);
            const keyHolder = key?.holderId ? userById.get(key.holderId) : undefined;

            let alignmentText = 'Ключ на вахте';
            let alignmentTone = 'text-[#5C626B]';

            if (slot.slotState === 'active') {
              if (key?.holderId === slot.teacherId) {
                alignmentText = 'Ключ выдан преподавателю';
                alignmentTone = 'text-[#1E6B4B]';
              } else if (key?.status === 'available') {
                alignmentText = 'Занятие идёт — ключ не выдан';
                alignmentTone = 'text-[#9A6B21]';
              } else if (keyHolder) {
                alignmentText = `Ключ у: ${keyHolder.fullName}`;
                alignmentTone = 'text-[#9A6B21]';
              }
            } else if (slot.slotState === 'completed') {
              if (key?.holderId === slot.teacherId || key?.status === 'overdue') {
                alignmentText = 'Занятие завершено — ключ не возвращён';
                alignmentTone = 'text-[#A82828]';
              } else {
                alignmentText = 'Завершено · ключ на вахте';
                alignmentTone = 'text-[#5C626B]';
              }
            } else if (key?.holderId === slot.teacherId) {
              alignmentText = 'Ключ выдан заблаговременно';
              alignmentTone = 'text-[#1E6B4B]';
            }

            const topStripe =
              slot.slotState === 'active'
                ? 'border-t-2 border-t-[#1F487E]'
                : slot.slotState === 'completed'
                  ? 'border-t-2 border-t-[#B8B2A6]'
                  : 'border-t-2 border-t-[#1E6B4B]';

            return (
              <div
                key={slot.id}
                className={`flex flex-col justify-between rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-4 ${topStripe}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-[#D5D0C7] pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded border border-[#D5D0C7] bg-[#1E242B] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#F4F2ED] tabular-nums">
                        {slot.startTime}–{slot.endTime}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          slot.slotState === 'active'
                            ? 'text-[#1F487E]'
                            : slot.slotState === 'completed'
                              ? 'text-[#5C626B]'
                              : 'text-[#1C2026]'
                        }`}
                      >
                        {slot.slotState === 'active'
                          ? 'Идёт сейчас'
                          : slot.slotState === 'completed'
                            ? 'Завершено'
                            : 'По расписанию'}
                      </span>
                    </div>

                    <span className="font-display text-sm font-bold text-[#1F487E] tabular-nums">
                      Ауд. {room?.number}
                    </span>
                  </div>

                  <div className="mt-3">
                    <h3 className="font-display text-base font-bold text-[#1C2026]">
                      {slot.subject}
                    </h3>
                    <div className="mt-1 text-xs text-[#5C626B]">
                      Группа <span className="font-semibold text-[#1C2026]">{slot.groupName}</span> ·{' '}
                      {teacher?.fullName || '—'}{' '}
                      {teacher?.telegramHandle && (
                        <span className="font-mono text-[#8B857A]">({teacher.telegramHandle})</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#D5D0C7] pt-3">
                  <span className={`text-xs font-semibold ${alignmentTone}`}>{alignmentText}</span>

                  <div className="flex items-center gap-1.5">
                    {key &&
                      key.status === 'available' &&
                      slot.slotState !== 'completed' &&
                      currentUser.role !== 'technician' && (
                        <button
                          type="button"
                          onClick={() => onOpenKeyAction('issue', key)}
                          className="inline-flex min-h-[30px] items-center gap-1.5 rounded bg-[#1F487E] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#193B68]"
                        >
                          <Key weight="regular" className="h-3.5 w-3.5" />
                          Выдать ключ
                        </button>
                      )}

                    {canManage &&
                      room &&
                      keyHolder &&
                      slot.slotState === 'completed' &&
                      key?.status !== 'available' && (
                        <button
                          type="button"
                          onClick={() => onSendReminder(room, keyHolder)}
                          className="inline-flex min-h-[30px] items-center gap-1.5 rounded border border-[#9A6B21]/40 bg-[#F8F1E1] px-2.5 py-1 text-xs font-semibold text-[#9A6B21] hover:bg-[#F2E5C7]"
                        >
                          <BellRinging weight="regular" className="h-3.5 w-3.5" />
                          Напомнить
                        </button>
                      )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => onDeleteSlot(slot.id)}
                        className="flex h-7 w-7 items-center justify-center rounded border border-[#D5D0C7] bg-[#F7F6F2] text-[#5C626B] hover:border-[#A82828]/50 hover:bg-[#F9EAEA] hover:text-[#A82828]"
                        aria-label="Удалить занятие"
                      >
                        <Trash weight="regular" className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E242B]/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D5D0C7] bg-[#1E242B] px-6 py-4 text-[#F4F2ED]">
              <div className="flex items-center gap-2.5">
                <CalendarPlus weight="regular" className="h-5 w-5 text-[#C89B4B]" />
                <h3 className="font-display text-base font-bold text-white">
                  Новое занятие в расписании
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="flex h-8 w-8 items-center justify-center rounded text-[#A4ABB5] hover:bg-white/10 hover:text-white"
                aria-label="Закрыть"
              >
                <X weight="regular" className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              {institutions.length > 1 && selectedInstitutionId === 'all' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                    Учебный корпус
                  </label>
                  <select
                    value={instId}
                    onChange={(e) => {
                      const nextInst = e.target.value;
                      setInstId(nextInst);
                      const first = rooms.find((r) => r.institutionId === nextInst);
                      if (first) setRoomId(first.id);
                    }}
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  >
                    {institutions.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                    Аудитория
                  </label>
                  <select
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    required
                  >
                    {(instRooms.length > 0 ? instRooms : rooms).map((r) => (
                      <option key={r.id} value={r.id}>
                        Ауд. {r.number} — {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                    Преподаватель
                  </label>
                  <select
                    value={teacherId}
                    onChange={(e) => setTeacherId(e.target.value)}
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    required
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Начало</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Окончание</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Статус</label>
                  <select
                    value={slotState}
                    onChange={(e) =>
                      setSlotState(e.target.value as 'completed' | 'active' | 'upcoming')
                    }
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  >
                    <option value="upcoming">Запланировано</option>
                    <option value="active">Идёт сейчас</option>
                    <option value="completed">Завершено</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                    Дисциплина
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Например: Базы данных"
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                    Учебная группа
                  </label>
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Например: ИТ-204"
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                    required
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3 py-2 text-xs font-semibold text-[#A82828]">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-[#D5D0C7] pt-4">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="min-h-[36px] rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-4 py-1.5 text-sm font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={submitting || rooms.length === 0 || teachers.length === 0}
                  className="min-h-[36px] rounded-md bg-[#1F487E] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#193B68] disabled:opacity-50"
                >
                  {submitting ? 'Сохранение...' : 'Сохранить занятие'}
                </button>
              </div>
              {rooms.length === 0 && (
                <div className="rounded-md border border-[#9A6B21]/40 bg-[#F8F1E1] px-3 py-2 text-xs text-[#9A6B21]">
                  Сначала добавьте хотя бы одну аудиторию в разделе «Сводка и план этажей».
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
