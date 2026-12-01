import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowsLeftRight,
  BellRinging,
  CalendarPlus,
  Columns,
  DotsSixVertical,
  Key,
  ListBullets,
  Trash,
  Wrench,
  X,
} from '@phosphor-icons/react';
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
  onMoveSlot: (slotId: string, targetRoomId: string) => Promise<void>;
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
  onMoveSlot,
  onDeleteSlot,
  onOpenKeyAction,
  onSendReminder,
}) => {
  const [stateFilter, setStateFilter] = useState<'all' | 'active' | 'upcoming' | 'completed'>('all');
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [showAdd, setShowAdd] = useState(false);

  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const [dragOverRoomId, setDragOverRoomId] = useState<string | null>(null);
  const [movingSlotId, setMovingSlotId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!rooms.some((r) => r.id === roomId)) {
      const next = instRooms[0] || rooms[0];
      setRoomId(next?.id || '');
    }
  }, [rooms, instRooms, roomId]);

  useEffect(() => {
    if (!teachers.some((t) => t.id === teacherId)) {
      setTeacherId(teachers[0]?.id || '');
    }
  }, [teachers, teacherId]);

  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const keyByRoomId = useMemo(() => new Map(keys.map((k) => [k.roomId, k])), [keys]);

  const sortedSchedule = useMemo(() => {
    return schedule
      .filter((s) => stateFilter === 'all' || s.slotState === stateFilter)
      .slice()
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [schedule, stateFilter]);

  const sortedRooms = useMemo(() => {
    return rooms
      .slice()
      .sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number, 'ru', { numeric: true }));
  }, [rooms]);

  const slotsByRoomId = useMemo(() => {
    const map = new Map<string, ScheduleSlot[]>();
    for (const room of sortedRooms) {
      map.set(room.id, []);
    }
    for (const slot of sortedSchedule) {
      const arr = map.get(slot.roomId);
      if (arr) {
        arr.push(slot);
      } else {
        map.set(slot.roomId, [slot]);
      }
    }
    return map;
  }, [sortedRooms, sortedSchedule]);

  const canManage = currentUser.role === 'super_admin' || currentUser.role === 'admin';
  const draggingSlot = useMemo(
    () => (draggingSlotId ? schedule.find((s) => s.id === draggingSlotId) || null : null),
    [draggingSlotId, schedule],
  );

  const executeMoveSlot = async (slotId: string, targetRoomId: string) => {
    const slot = schedule.find((s) => s.id === slotId);
    if (!slot || slot.roomId === targetRoomId) return;
    setMovingSlotId(slotId);
    setMoveError(null);
    try {
      await onMoveSlot(slotId, targetRoomId);
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'Не удалось перенести занятие');
    } finally {
      setMovingSlotId(null);
    }
  };

  const handleDragStart = (e: React.DragEvent<HTMLElement>, slot: ScheduleSlot) => {
    if (!canManage) return;
    setDraggingSlotId(slot.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', slot.id);
  };

  const handleDragEnd = () => {
    setDraggingSlotId(null);
    setDragOverRoomId(null);
  };

  const handleRoomDragOver = (e: React.DragEvent<HTMLDivElement>, targetRoomId: string) => {
    if (!canManage || !draggingSlotId) return;
    const slot = schedule.find((s) => s.id === draggingSlotId);
    if (!slot || slot.roomId === targetRoomId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverRoomId !== targetRoomId) {
      setDragOverRoomId(targetRoomId);
    }
  };

  const handleRoomDrop = async (e: React.DragEvent<HTMLDivElement>, targetRoomId: string) => {
    e.preventDefault();
    if (!canManage) return;
    const droppedId = e.dataTransfer.getData('text/plain') || draggingSlotId;
    setDraggingSlotId(null);
    setDragOverRoomId(null);
    if (!droppedId) return;
    await executeMoveSlot(droppedId, targetRoomId);
  };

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

  const getAlignmentInfo = (slot: ScheduleSlot) => {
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
    return { key, keyHolder, alignmentText, alignmentTone };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-3 lg:flex-row lg:items-center lg:justify-between">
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-md border border-[#D5D0C7] bg-[#EAE7E1] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`flex min-h-[30px] items-center gap-1.5 rounded px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'board'
                  ? 'bg-[#F7F6F2] text-[#1C2026] shadow-xs'
                  : 'text-[#5C626B] hover:text-[#1C2026]'
              }`}
            >
              <Columns weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
              По аудиториям
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex min-h-[30px] items-center gap-1.5 rounded px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'list'
                  ? 'bg-[#F7F6F2] text-[#1C2026] shadow-xs'
                  : 'text-[#5C626B] hover:text-[#1C2026]'
              }`}
            >
              <ListBullets weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
              Лента
            </button>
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
      </div>

      {canManage && viewMode === 'board' && rooms.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D5D0C7] bg-[#EFECE6] px-4 py-2 text-xs text-[#5C626B]">
          <div className="flex items-center gap-2">
            <ArrowsLeftRight weight="regular" className="h-4 w-4 shrink-0 text-[#1F487E]" />
            <span>
              Перетащите карточку занятия в колонку другой аудитории (drag-and-drop), чтобы оперативно изменить план.
            </span>
          </div>
          {movingSlotId && (
            <span className="font-semibold text-[#1F487E]">Перенос занятия…</span>
          )}
        </div>
      )}

      {moveError && (
        <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-4 py-2.5 text-xs font-semibold text-[#A82828]">
          {moveError}
        </div>
      )}

      {viewMode === 'board' ? (
        sortedRooms.length === 0 ? (
          <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-6 py-12 text-center text-sm text-[#5C626B]">
            Аудитории ещё не добавлены. Зарегистрируйте аудитории, чтобы распределять занятия по кабинетам.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sortedRooms.map((room) => {
              const roomSlots = slotsByRoomId.get(room.id) || [];
              const roomKey = keyByRoomId.get(room.id);
              const holder = roomKey?.holderId ? userById.get(roomKey.holderId) : undefined;
              const isDropTarget =
                canManage &&
                dragOverRoomId === room.id &&
                draggingSlot !== null &&
                draggingSlot.roomId !== room.id;
              const isCandidateWhileDragging =
                canManage && draggingSlot !== null && draggingSlot.roomId !== room.id;

              return (
                <div
                  key={room.id}
                  onDragOver={(e) => handleRoomDragOver(e, room.id)}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      if (dragOverRoomId === room.id) setDragOverRoomId(null);
                    }
                  }}
                  onDrop={(e) => void handleRoomDrop(e, room.id)}
                  className={`flex min-h-[220px] flex-col rounded-lg border transition-colors ${
                    isDropTarget
                      ? 'border-2 border-dashed border-[#1F487E] bg-[#E9EFF7]/75'
                      : isCandidateWhileDragging
                        ? 'border-dashed border-[#1F487E]/50 bg-[#F7F6F2]'
                        : 'border-[#D5D0C7] bg-[#F7F6F2]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#D5D0C7] bg-[#EFECE6] px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#1F487E] tabular-nums">
                          Ауд. {room.number}
                        </span>
                        <span className="rounded border border-[#D5D0C7] bg-[#F7F6F2] px-1.5 py-0.5 font-mono text-[10px] text-[#5C626B] tabular-nums">
                          {room.floor} эт. · {room.capacity} м.
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs font-semibold text-[#1C2026]">
                        {room.name}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {room.status === 'maintenance' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-[#A82828]/30 bg-[#F9EAEA] px-2 py-0.5 text-[10px] font-semibold text-[#A82828]">
                          <Wrench weight="regular" className="h-3 w-3" />
                          Ремонт
                        </span>
                      ) : (
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                            roomKey?.status === 'available'
                              ? 'border-[#1E6B4B]/30 bg-[#EAF4EF] text-[#1E6B4B]'
                              : 'border-[#9A6B21]/30 bg-[#F8F1E1] text-[#9A6B21]'
                          }`}
                        >
                          {roomKey?.status === 'available'
                            ? 'Ключ на вахте'
                            : holder
                              ? holder.fullName.split(' ')[0]
                              : 'Выдан'}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-[#8B857A] tabular-nums">
                        {roomSlots.length} зан.
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5 p-3">
                    {isDropTarget && (
                      <div className="rounded-md border border-dashed border-[#1F487E] bg-[#F7F6F2] px-3 py-2 text-center text-xs font-semibold text-[#1F487E]">
                        Отпустите, чтобы перенести в ауд. {room.number}
                      </div>
                    )}

                    {roomSlots.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-[#D5D0C7] bg-[#EAE7E1]/35 px-3 py-6 text-center text-xs text-[#8B857A]">
                        {canManage
                          ? 'Нет занятий — перетащите карточку сюда'
                          : 'В этой аудитории занятий нет'}
                      </div>
                    ) : (
                      roomSlots.map((slot) => {
                        const teacher = userById.get(slot.teacherId);
                        const { key, keyHolder, alignmentText, alignmentTone } =
                          getAlignmentInfo(slot);
                        const isDragging = draggingSlotId === slot.id;
                        const isMoving = movingSlotId === slot.id;

                        const stripe =
                          slot.slotState === 'active'
                            ? 'border-l-4 border-l-[#1F487E]'
                            : slot.slotState === 'completed'
                              ? 'border-l-4 border-l-[#B8B2A6]'
                              : 'border-l-4 border-l-[#1E6B4B]';

                        return (
                          <div
                            key={slot.id}
                            draggable={canManage && !isMoving}
                            onDragStart={(e) => handleDragStart(e, slot)}
                            onDragEnd={handleDragEnd}
                            className={`rounded-md border border-[#D5D0C7] bg-[#F7F6F2] p-3 shadow-2xs transition-opacity ${stripe} ${
                              canManage ? 'cursor-grab active:cursor-grabbing' : ''
                            } ${isDragging || isMoving ? 'opacity-50' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {canManage && (
                                  <DotsSixVertical
                                    weight="bold"
                                    className="h-4 w-4 shrink-0 text-[#8B857A]"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="rounded bg-[#1E242B] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#F4F2ED] tabular-nums">
                                  {slot.startTime}–{slot.endTime}
                                </span>
                              </div>
                              <span
                                className={`text-[11px] font-semibold ${
                                  slot.slotState === 'active'
                                    ? 'text-[#1F487E]'
                                    : slot.slotState === 'completed'
                                      ? 'text-[#5C626B]'
                                      : 'text-[#1E6B4B]'
                                }`}
                              >
                                {slot.slotState === 'active'
                                  ? 'Идёт'
                                  : slot.slotState === 'completed'
                                    ? 'Завершено'
                                    : 'План'}
                              </span>
                            </div>

                            <div className="mt-2 font-display text-sm font-bold text-[#1C2026]">
                              {slot.subject}
                            </div>
                            <div className="mt-0.5 text-xs text-[#5C626B]">
                              Гр. <span className="font-semibold text-[#1C2026]">{slot.groupName}</span>{' '}
                              · {teacher?.fullName || '—'}
                            </div>

                            <div className={`mt-2 text-[11px] font-semibold ${alignmentTone}`}>
                              {alignmentText}
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D5D0C7] pt-2">
                              {canManage && sortedRooms.length > 1 ? (
                                <select
                                  value={slot.roomId}
                                  disabled={isMoving}
                                  onChange={(e) => void executeMoveSlot(slot.id, e.target.value)}
                                  aria-label="Перенести в аудиторию"
                                  className="max-w-[155px] rounded border border-[#D5D0C7] bg-[#EAE7E1]/60 px-2 py-1 text-[11px] font-medium text-[#1C2026] focus:border-[#1F487E] focus:outline-none"
                                >
                                  {sortedRooms.map((target) => (
                                    <option key={target.id} value={target.id}>
                                      Ауд. {target.number}
                                      {target.id === slot.roomId ? ' (текущая)' : ''}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span />
                              )}

                              <div className="flex items-center gap-1">
                                {key &&
                                  key.status === 'available' &&
                                  slot.slotState !== 'completed' &&
                                  currentUser.role !== 'technician' && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenKeyAction('issue', key)}
                                      className="inline-flex h-7 items-center gap-1 rounded bg-[#1F487E] px-2 text-[11px] font-semibold text-white hover:bg-[#193B68]"
                                    >
                                      <Key weight="regular" className="h-3 w-3" />
                                      Ключ
                                    </button>
                                  )}

                                {canManage &&
                                  keyHolder &&
                                  slot.slotState === 'completed' &&
                                  key?.status !== 'available' && (
                                    <button
                                      type="button"
                                      onClick={() => onSendReminder(room, keyHolder)}
                                      className="inline-flex h-7 items-center gap-1 rounded border border-[#9A6B21]/40 bg-[#F8F1E1] px-2 text-[11px] font-semibold text-[#9A6B21] hover:bg-[#F2E5C7]"
                                    >
                                      <BellRinging weight="regular" className="h-3 w-3" />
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
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : sortedSchedule.length === 0 ? (
        <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-6 py-12 text-center text-sm text-[#5C626B]">
          По выбранному фильтру занятий в расписании нет.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {sortedSchedule.map((slot) => {
            const room = roomById.get(slot.roomId);
            const teacher = userById.get(slot.teacherId);
            const { key, keyHolder, alignmentText, alignmentTone } = getAlignmentInfo(slot);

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
                    {canManage && sortedRooms.length > 1 && (
                      <select
                        value={slot.roomId}
                        disabled={movingSlotId === slot.id}
                        onChange={(e) => void executeMoveSlot(slot.id, e.target.value)}
                        aria-label="Сменить аудиторию"
                        className="rounded border border-[#D5D0C7] bg-[#EAE7E1]/60 px-2 py-1 text-xs font-medium text-[#1C2026] focus:border-[#1F487E] focus:outline-none"
                      >
                        {sortedRooms.map((target) => (
                          <option key={target.id} value={target.id}>
                            Ауд. {target.number}
                          </option>
                        ))}
                      </select>
                    )}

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
