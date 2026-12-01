import { html, useEffect, useMemo, useState } from '/vendor/react-runtime.js';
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
} from '../Icons.js';

export const ScheduleView = ({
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
  const [stateFilter, setStateFilter] = useState('all');
  const [viewMode, setViewMode] = useState('board');
  const [showAdd, setShowAdd] = useState(false);

  const [draggingSlotId, setDraggingSlotId] = useState(null);
  const [dragOverRoomId, setDragOverRoomId] = useState(null);
  const [movingSlotId, setMovingSlotId] = useState(null);
  const [moveError, setMoveError] = useState(null);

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
  const [slotState, setSlotState] = useState('upcoming');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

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
    const map = new Map();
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

  const executeMoveSlot = async (slotId, targetRoomId) => {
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

  const handleDragStart = (e, slot) => {
    if (!canManage) return;
    setDraggingSlotId(slot.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', slot.id);
  };

  const handleDragEnd = () => {
    setDraggingSlotId(null);
    setDragOverRoomId(null);
  };

  const handleRoomDragOver = (e, targetRoomId) => {
    if (!canManage || !draggingSlotId) return;
    const slot = schedule.find((s) => s.id === draggingSlotId);
    if (!slot || slot.roomId === targetRoomId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverRoomId !== targetRoomId) {
      setDragOverRoomId(targetRoomId);
    }
  };

  const handleRoomDrop = async (e, targetRoomId) => {
    e.preventDefault();
    if (!canManage) return;
    const droppedId = e.dataTransfer.getData('text/plain') || draggingSlotId;
    setDraggingSlotId(null);
    setDragOverRoomId(null);
    if (!droppedId) return;
    await executeMoveSlot(droppedId, targetRoomId);
  };

  const handleSubmit = async (e) => {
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

  const getAlignmentInfo = (slot) => {
    const key = keyByRoomId.get(slot.roomId);
    const keyHolder = key?.holderId ? userById.get(key.holderId) : undefined;
    let alignmentText = 'Ключ на вахте';
    let alignmentTone = 'text-[#64748B]';

    if (slot.slotState === 'active') {
      if (key?.holderId === slot.teacherId) {
        alignmentText = 'Ключ выдан преподавателю';
        alignmentTone = 'text-[#0F766E]';
      } else if (key?.status === 'available') {
        alignmentText = 'Занятие идёт — ключ не выдан';
        alignmentTone = 'text-[#B45309]';
      } else if (keyHolder) {
        alignmentText = `Ключ у: ${keyHolder.fullName}`;
        alignmentTone = 'text-[#B45309]';
      }
    } else if (slot.slotState === 'completed') {
      if (key?.holderId === slot.teacherId || key?.status === 'overdue') {
        alignmentText = 'Занятие завершено — ключ не сдан';
        alignmentTone = 'text-[#BE123C]';
      } else {
        alignmentText = 'Завершено · ключ на вахте';
        alignmentTone = 'text-[#64748B]';
      }
    } else if (key?.holderId === slot.teacherId) {
      alignmentText = 'Ключ выдан заблаговременно';
      alignmentTone = 'text-[#0F766E]';
    }
    return { key, keyHolder, alignmentText, alignmentTone };
  };

  return html`
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
          ${[
            { id: 'all', label: 'Все' },
            { id: 'active', label: 'Идут сейчас' },
            { id: 'upcoming', label: 'По плану' },
            { id: 'completed', label: 'Завершены' },
          ].map(
            (t) => html`
              <button
                key=${t.id}
                type="button"
                onClick=${() => setStateFilter(t.id)}
                className=${`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  stateFilter === t.id
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                ${t.label}
              </button>
            `,
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F1F5F9] p-1 sm:flex">
            <button
              type="button"
              onClick=${() => setViewMode('board')}
              className=${`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'board'
                  ? 'bg-white text-[#0F172A] shadow-2xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <${Columns} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>По аудиториям</span>
            </button>
            <button
              type="button"
              onClick=${() => setViewMode('list')}
              className=${`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'list'
                  ? 'bg-white text-[#0F172A] shadow-2xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <${ListBullets} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>Лента</span>
            </button>
          </div>

          ${canManage &&
          html`
            <button
              type="button"
              onClick=${() => {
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
              className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <${CalendarPlus} weight="regular" className="h-4 w-4 shrink-0" />
              <span>Добавить занятие</span>
            </button>
          `}
        </div>
      </div>

      ${canManage &&
      viewMode === 'board' &&
      rooms.length > 0 &&
      html`
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#EFF6FF]/60 px-4 py-2.5 text-xs text-[#1E40AF]">
          <div className="flex items-center gap-2">
            <${ArrowsLeftRight} weight="regular" className="h-4 w-4 shrink-0" />
            <span>
              Перетащите карточку занятия в колонку другой аудитории (или выберите кабинет в списке карточки).
            </span>
          </div>
          ${movingSlotId && html`<span className="font-semibold">Перенос занятия…</span>`}
        </div>
      `}

      ${moveError &&
      html`
        <div className="rounded-xl border border-[#BE123C]/25 bg-[#FFF1F2] px-4 py-2.5 text-xs font-semibold text-[#BE123C]">
          ${moveError}
        </div>
      `}

      ${viewMode === 'board'
        ? sortedRooms.length === 0
          ? html`
              <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-sm text-[#64748B]">
                Аудитории ещё не добавлены. Зарегистрируйте аудитории, чтобы распределять занятия по кабинетам.
              </div>
            `
          : html`
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                ${sortedRooms.map((room) => {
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

                  return html`
                    <div
                      key=${room.id}
                      onDragOver=${(e) => handleRoomDragOver(e, room.id)}
                      onDragLeave=${(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                          if (dragOverRoomId === room.id) setDragOverRoomId(null);
                        }
                      }}
                      onDrop=${(e) => void handleRoomDrop(e, room.id)}
                      className=${`flex min-h-[220px] flex-col rounded-2xl border transition-all ${
                        isDropTarget
                          ? 'border-2 border-dashed border-[#1D4ED8] bg-[#EFF6FF]'
                          : isCandidateWhileDragging
                            ? 'border-dashed border-[#93C5FD] bg-white'
                            : 'border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#1D4ED8] tabular-nums">
                              Ауд. ${room.number}
                            </span>
                            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                              ${room.floor} эт. · ${room.capacity} м.
                            </span>
                          </div>
                          <div className="mt-0.5 truncate font-display text-xs font-bold text-[#0F172A]">
                            ${room.name}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          ${room.status === 'maintenance'
                            ? html`
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BE123C]">
                                  <${Wrench} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                  <span>Ремонт</span>
                                </span>
                              `
                            : html`
                                <span
                                  className=${`text-[11px] font-semibold ${
                                    roomKey?.status === 'available' ? 'text-[#0F766E]' : 'text-[#B45309]'
                                  }`}
                                >
                                  ${roomKey?.status === 'available'
                                    ? 'Ключ на вахте'
                                    : holder
                                      ? holder.fullName.split(' ')[0]
                                      : 'Выдан'}
                                </span>
                              `}
                          <span className="font-mono text-[10px] text-[#94A3B8] tabular-nums">
                            ${roomSlots.length} зан.
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col gap-2.5 bg-[#F8FAFC] p-3">
                        ${isDropTarget &&
                        html`
                          <div className="rounded-xl border border-dashed border-[#1D4ED8] bg-white px-3 py-2 text-center text-xs font-semibold text-[#1D4ED8]">
                            Отпустите для переноса в ауд. ${room.number}
                          </div>
                        `}

                        ${roomSlots.length === 0
                          ? html`
                              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white/60 px-3 py-6 text-center text-xs text-[#64748B]">
                                ${canManage
                                  ? 'Нет занятий — перетащите карточку сюда'
                                  : 'В этой аудитории занятий нет'}
                              </div>
                            `
                          : roomSlots.map((slot) => {
                              const teacher = userById.get(slot.teacherId);
                              const { key, keyHolder, alignmentText, alignmentTone } =
                                getAlignmentInfo(slot);
                              const isDragging = draggingSlotId === slot.id;
                              const isMoving = movingSlotId === slot.id;

                              const statusDot =
                                slot.slotState === 'active'
                                  ? 'bg-[#1D4ED8]'
                                  : slot.slotState === 'completed'
                                    ? 'bg-[#94A3B8]'
                                    : 'bg-[#0F766E]';

                              return html`
                                <div
                                  key=${slot.id}
                                  draggable=${canManage && !isMoving}
                                  onDragStart=${(e) => handleDragStart(e, slot)}
                                  onDragEnd=${handleDragEnd}
                                  className=${`rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs transition-opacity ${
                                    canManage ? 'cursor-grab active:cursor-grabbing' : ''
                                  } ${isDragging || isMoving ? 'opacity-50' : ''}`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      ${canManage &&
                                      html`
                                        <${DotsSixVertical}
                                          weight="bold"
                                          className="h-4 w-4 shrink-0 text-[#94A3B8]"
                                          aria-hidden="true"
                                        />
                                      `}
                                      <span className="rounded-lg bg-[#0F172A] px-2 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                                        ${slot.startTime}–${slot.endTime}
                                      </span>
                                    </div>
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#475569]">
                                      <span className=${`h-2 w-2 rounded-full ${statusDot}`}></span>
                                      ${slot.slotState === 'active'
                                        ? 'Идёт'
                                        : slot.slotState === 'completed'
                                          ? 'Завершено'
                                          : 'План'}
                                    </span>
                                  </div>

                                  <div className="mt-2 font-display text-sm font-bold text-[#0F172A]">
                                    ${slot.subject}
                                  </div>
                                  <div className="mt-0.5 text-xs text-[#64748B]">
                                    Гр. <span className="font-semibold text-[#0F172A]">${slot.groupName}</span>{' '}
                                    · ${teacher?.fullName || '—'}
                                  </div>

                                  <div className=${`mt-2 text-[11px] font-semibold ${alignmentTone}`}>
                                    ${alignmentText}
                                  </div>

                                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                                    ${canManage && sortedRooms.length > 1
                                      ? html`
                                          <select
                                            value=${slot.roomId}
                                            disabled=${isMoving}
                                            onChange=${(e) => void executeMoveSlot(slot.id, e.target.value)}
                                            aria-label="Перенести в аудиторию"
                                            className="min-h-[34px] max-w-[160px] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                                          >
                                            ${sortedRooms.map(
                                              (target) => html`
                                                <option key=${target.id} value=${target.id}>
                                                  Ауд. ${target.number}${target.id === slot.roomId ? ' (текущая)' : ''}
                                                </option>
                                              `,
                                            )}
                                          </select>
                                        `
                                      : html`<span></span>`}

                                    <div className="flex shrink-0 items-center gap-1.5">
                                      ${key &&
                                      key.status === 'available' &&
                                      slot.slotState !== 'completed' &&
                                      currentUser.role !== 'technician' &&
                                      html`
                                        <button
                                          type="button"
                                          onClick=${() => onOpenKeyAction('issue', key)}
                                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#1D4ED8] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1E40AF]"
                                        >
                                          <${Key} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                          <span>Ключ</span>
                                        </button>
                                      `}

                                      ${canManage &&
                                      keyHolder &&
                                      slot.slotState === 'completed' &&
                                      key?.status !== 'available' &&
                                      html`
                                        <button
                                          type="button"
                                          onClick=${() => onSendReminder(room, keyHolder)}
                                          className="inline-flex min-h-[34px] items-center justify-center rounded-lg bg-[#FFFBEB] px-2.5 text-[#B45309] hover:bg-[#FEF3C7]"
                                          aria-label="Напомнить о ключе"
                                        >
                                          <${BellRinging} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                        </button>
                                      `}

                                      ${canManage &&
                                      html`
                                        <button
                                          type="button"
                                          onClick=${() => onDeleteSlot(slot.id)}
                                          className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
                                          aria-label="Удалить занятие"
                                        >
                                          <${Trash} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                        </button>
                                      `}
                                    </div>
                                  </div>
                                </div>
                              `;
                            })}
                      </div>
                    </div>
                  `;
                })}
              </div>
            `
        : sortedSchedule.length === 0
          ? html`
              <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-sm text-[#64748B]">
                По выбранному фильтру занятий в расписании нет.
              </div>
            `
          : html`
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                ${sortedSchedule.map((slot) => {
                  const room = roomById.get(slot.roomId);
                  const teacher = userById.get(slot.teacherId);
                  const { key, keyHolder, alignmentText, alignmentTone } = getAlignmentInfo(slot);

                  return html`
                    <div
                      key=${slot.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                          <div className="flex items-center gap-2.5">
                            <span className="rounded-lg bg-[#0F172A] px-2.5 py-1 font-mono text-xs font-semibold text-white tabular-nums">
                              ${slot.startTime}–${slot.endTime}
                            </span>
                            <span
                              className=${`text-xs font-semibold ${
                                slot.slotState === 'active'
                                  ? 'text-[#1D4ED8]'
                                  : slot.slotState === 'completed'
                                    ? 'text-[#64748B]'
                                    : 'text-[#0F766E]'
                              }`}
                            >
                              ${slot.slotState === 'active'
                                ? 'Идёт сейчас'
                                : slot.slotState === 'completed'
                                  ? 'Завершено'
                                  : 'По расписанию'}
                            </span>
                          </div>

                          <span className="font-mono text-sm font-bold text-[#1D4ED8] tabular-nums">
                            Ауд. ${room?.number}
                          </span>
                        </div>

                        <div className="mt-3">
                          <h3 className="font-display text-base font-bold text-[#0F172A]">
                            ${slot.subject}
                          </h3>
                          <div className="mt-1 text-xs text-[#64748B]">
                            Группа <span className="font-semibold text-[#0F172A]">${slot.groupName}</span> ·{' '}
                            ${teacher?.fullName || '—'}{' '}
                            ${teacher?.telegramHandle &&
                            html`
                              <span className="font-mono text-[#94A3B8]">(${teacher.telegramHandle})</span>
                            `}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
                        <span className=${`text-xs font-semibold ${alignmentTone}`}>${alignmentText}</span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          ${canManage &&
                          sortedRooms.length > 1 &&
                          html`
                            <select
                              value=${slot.roomId}
                              disabled=${movingSlotId === slot.id}
                              onChange=${(e) => void executeMoveSlot(slot.id, e.target.value)}
                              aria-label="Сменить аудиторию"
                              className="min-h-[36px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                            >
                              ${sortedRooms.map(
                                (target) => html`
                                  <option key=${target.id} value=${target.id}>
                                    Ауд. ${target.number}
                                  </option>
                                `,
                              )}
                            </select>
                          `}

                          ${key &&
                          key.status === 'available' &&
                          slot.slotState !== 'completed' &&
                          currentUser.role !== 'technician' &&
                          html`
                            <button
                              type="button"
                              onClick=${() => onOpenKeyAction('issue', key)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                            >
                              <${Key} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                              <span>Выдать ключ</span>
                            </button>
                          `}

                          ${canManage &&
                          room &&
                          keyHolder &&
                          slot.slotState === 'completed' &&
                          key?.status !== 'available' &&
                          html`
                            <button
                              type="button"
                              onClick=${() => onSendReminder(room, keyHolder)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#FFFBEB] px-3 text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7]"
                            >
                              <${BellRinging} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                              <span>Напомнить</span>
                            </button>
                          `}

                          ${canManage &&
                          html`
                            <button
                              type="button"
                              onClick=${() => onDeleteSlot(slot.id)}
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
                              aria-label="Удалить занятие"
                            >
                              <${Trash} weight="regular" className="h-4 w-4 shrink-0" />
                            </button>
                          `}
                        </div>
                      </div>
                    </div>
                  `;
                })}
              </div>
            `}

      ${showAdd &&
      html`
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white text-[#0F172A] shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2.5">
                <${CalendarPlus} weight="regular" className="h-5 w-5 shrink-0 text-[#1D4ED8]" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Новое занятие в расписании
                </h3>
              </div>
              <button
                type="button"
                onClick=${() => setShowAdd(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F8FAFC]"
                aria-label="Закрыть"
              >
                <${X} weight="bold" className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit=${handleSubmit} className="space-y-4 p-5 sm:p-6">
              ${institutions.length > 1 &&
              selectedInstitutionId === 'all' &&
              html`
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Учебный корпус
                  </label>
                  <select
                    value=${instId}
                    onChange=${(e) => {
                      const nextInst = e.target.value;
                      setInstId(nextInst);
                      const first = rooms.find((r) => r.institutionId === nextInst);
                      if (first) setRoomId(first.id);
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  >
                    ${institutions.map(
                      (i) => html`
                        <option key=${i.id} value=${i.id}>${i.shortName}</option>
                      `,
                    )}
                  </select>
                </div>
              `}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Аудитория
                  </label>
                  <select
                    value=${roomId}
                    onChange=${(e) => setRoomId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    required
                  >
                    ${(instRooms.length > 0 ? instRooms : rooms).map(
                      (r) => html`
                        <option key=${r.id} value=${r.id}>
                          Ауд. ${r.number} — ${r.name}
                        </option>
                      `,
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Преподаватель
                  </label>
                  <select
                    value=${teacherId}
                    onChange=${(e) => setTeacherId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    required
                  >
                    ${teachers.map(
                      (t) => html`
                        <option key=${t.id} value=${t.id}>${t.fullName}</option>
                      `,
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">Начало</label>
                  <input
                    type="time"
                    value=${startTime}
                    onChange=${(e) => setStartTime(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">Окончание</label>
                  <input
                    type="time"
                    value=${endTime}
                    onChange=${(e) => setEndTime(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">Статус</label>
                  <select
                    value=${slotState}
                    onChange=${(e) => setSlotState(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  >
                    <option value="upcoming">Запланировано</option>
                    <option value="active">Идёт сейчас</option>
                    <option value="completed">Завершено</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Дисциплина
                  </label>
                  <input
                    type="text"
                    value=${subject}
                    onChange=${(e) => setSubject(e.target.value)}
                    placeholder="Например: Базы данных"
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Учебная группа
                  </label>
                  <input
                    type="text"
                    value=${groupName}
                    onChange=${(e) => setGroupName(e.target.value)}
                    placeholder="Например: ИТ-204"
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    required
                  />
                </div>
              </div>

              ${error &&
              html`
                <div className="rounded-xl border border-[#BE123C]/25 bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C]">
                  ${error}
                </div>
              `}

              <div className="flex flex-col-reverse gap-2.5 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick=${() => setShowAdd(false)}
                  className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled=${submitting || rooms.length === 0 || teachers.length === 0}
                  className="min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  ${submitting ? 'Сохранение...' : 'Сохранить занятие'}
                </button>
              </div>
              ${rooms.length === 0 &&
              html`
                <div className="rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#B45309]">
                  Сначала добавьте хотя бы одну аудиторию в разделе «Сводка и этажи».
                </div>
              `}
            </form>
          </div>
        </div>
      `}
    </div>
  `;
};
