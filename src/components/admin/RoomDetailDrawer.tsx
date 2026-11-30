import React, { useState } from 'react';
import {
  ArrowUUpLeft,
  ArrowsLeftRight,
  Bell,
  CalendarBlank,
  CheckCircle,
  Key,
  WarningOctagon,
  Wrench,
  X,
} from '@phosphor-icons/react';
import type {
  DefectReport,
  Institution,
  KeyAsset,
  Room,
  ScheduleSlot,
  UserProfile,
} from '../../types/roomflow.ts';
import {
  DEFECT_PRIORITY_LABELS,
  DEFECT_STATUS_LABELS,
  KEY_STATUS_LABELS,
  ROOM_STATUS_LABELS,
  formatDateTime,
} from '../../utils/formatters.ts';
import type { KeyModalMode } from '../modals/KeyActionModal.tsx';

interface RoomDetailDrawerProps {
  room: Room;
  institution: Institution | undefined;
  keyAsset: KeyAsset | undefined;
  users: UserProfile[];
  currentUser: UserProfile;
  scheduleSlots: ScheduleSlot[];
  defects: DefectReport[];
  onClose: () => void;
  onOpenKeyAction: (mode: KeyModalMode, keyAsset: KeyAsset) => void;
  onOpenDefectModal: (roomId: string) => void;
  onUpdateRoom: (
    roomId: string,
    patch: { status?: 'active' | 'maintenance'; responsibleTeacherId?: string | null },
  ) => Promise<void>;
  onSendReminder: (room: Room, holder: UserProfile) => Promise<void>;
}

export const RoomDetailDrawer: React.FC<RoomDetailDrawerProps> = ({
  room,
  institution,
  keyAsset,
  users,
  currentUser,
  scheduleSlots,
  defects,
  onClose,
  onOpenKeyAction,
  onOpenDefectModal,
  onUpdateRoom,
  onSendReminder,
}) => {
  const [saving, setSaving] = useState(false);

  const holder = keyAsset?.holderId ? users.find((u) => u.id === keyAsset.holderId) : undefined;
  const responsible = room.responsibleTeacherId
    ? users.find((u) => u.id === room.responsibleTeacherId)
    : undefined;
  const teachers = users.filter(
    (u) =>
      u.active &&
      (u.role === 'teacher' || u.role === 'admin') &&
      u.institutionIds.includes(room.institutionId),
  );

  const canManageRoom = currentUser.role === 'super_admin' || currentUser.role === 'admin';
  const canToggleMaintenance = canManageRoom || currentUser.role === 'technician';
  const canOperateKey =
    keyAsset &&
    currentUser.role !== 'technician' &&
    (currentUser.role !== 'teacher' ||
      keyAsset.status === 'available' ||
      keyAsset.holderId === currentUser.id);

  const handleStatusToggle = async () => {
    setSaving(true);
    try {
      await onUpdateRoom(room.id, {
        status: room.status === 'active' ? 'maintenance' : 'active',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResponsibleChange = async (teacherId: string) => {
    setSaving(true);
    try {
      await onUpdateRoom(room.id, {
        responsibleTeacherId: teacherId || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#1E242B]/50">
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026]"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between border-b border-[#D5D0C7] bg-[#1E242B] px-6 py-4 text-[#F4F2ED]">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A4ABB5]">
              <span>{institution?.shortName}</span>
              <span aria-hidden="true">·</span>
              <span>{room.building}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{room.floor} этаж</span>
              <span aria-hidden="true">·</span>
              <span>{room.type}</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-white">
              Аудитория <span className="font-mono text-[#C89B4B]">{room.number}</span> — {room.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#A4ABB5] hover:bg-white/10 hover:text-white"
            aria-label="Закрыть панель"
          >
            <X weight="regular" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <section className="border-b border-[#D5D0C7] pb-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1C2026]">Состояние ключа</h3>
              {keyAsset && (
                <span className="font-mono text-xs font-semibold text-[#1F487E]">{keyAsset.code}</span>
              )}
            </div>

            {keyAsset ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 p-4">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2026]">
                      {keyAsset.status === 'available' && (
                        <CheckCircle weight="regular" className="h-4 w-4 text-[#1E6B4B]" />
                      )}
                      {(keyAsset.status === 'issued' || keyAsset.status === 'transferred') && (
                        <Key weight="regular" className="h-4 w-4 text-[#9A6B21]" />
                      )}
                      {keyAsset.status === 'overdue' && (
                        <WarningOctagon weight="regular" className="h-4 w-4 text-[#A82828]" />
                      )}
                      <span>{KEY_STATUS_LABELS[keyAsset.status]}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#5C626B]">
                      {holder
                        ? `Держатель: ${holder.fullName} (${holder.telegramHandle})`
                        : 'Находится на вахте корпуса'}
                    </div>
                    {keyAsset.expectedReturnAt && (
                      <div className="mt-1 font-mono text-xs text-[#5C626B] tabular-nums">
                        Плановый возврат: {formatDateTime(keyAsset.expectedReturnAt)}
                      </div>
                    )}
                  </div>

                  {canOperateKey && (
                    <div className="flex flex-wrap gap-2">
                      {keyAsset.status === 'available' ? (
                        <button
                          type="button"
                          onClick={() => onOpenKeyAction('issue', keyAsset)}
                          className="min-h-[34px] rounded-md bg-[#1F487E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68] whitespace-nowrap"
                        >
                          {currentUser.role === 'teacher' ? 'Взять ключ' : 'Выдать ключ'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenKeyAction('transfer', keyAsset)}
                            className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-3 py-1.5 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1] whitespace-nowrap"
                          >
                            <ArrowsLeftRight weight="regular" className="h-3.5 w-3.5 text-[#1F487E]" />
                            Передать
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenKeyAction('return', keyAsset)}
                            className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#1E6B4B]/30 bg-[#EAF4EF] px-3 py-1.5 text-xs font-semibold text-[#1E6B4B] hover:bg-[#DCECE4] whitespace-nowrap"
                          >
                            <ArrowUUpLeft weight="regular" className="h-3.5 w-3.5" />
                            Возврат
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {holder && canManageRoom && (
                  <button
                    type="button"
                    onClick={() => onSendReminder(room, holder)}
                    className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-md border border-[#9A6B21]/40 bg-[#F8F1E1] px-4 py-2 text-xs font-semibold text-[#9A6B21] transition-colors hover:bg-[#F2E5C7]"
                  >
                    <Bell weight="regular" className="h-3.5 w-3.5" />
                    Отправить напоминание о возврате ({holder.telegramHandle})
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#5C626B]">Ключ для данной аудитории не зарегистрирован.</p>
            )}
          </section>

          <section className="space-y-4 border-b border-[#D5D0C7] pb-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1C2026]">Эксплуатация и ответственный</h3>
              <span
                className={`text-xs font-semibold ${
                  room.status === 'active' ? 'text-[#1E6B4B]' : 'text-[#A82828]'
                }`}
              >
                {ROOM_STATUS_LABELS[room.status]}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Ответственный преподаватель
                </label>
                {canManageRoom ? (
                  <select
                    value={room.responsibleTeacherId || ''}
                    disabled={saving}
                    onChange={(e) => handleResponsibleChange(e.target.value)}
                    className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  >
                    <option value="">Не назначен</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-sm text-[#1C2026]">
                    {responsible ? `${responsible.fullName} (${responsible.telegramHandle})` : 'Не назначен'}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 text-xs font-medium text-[#5C626B]">Вместимость и оснащение</div>
                <div className="text-xs text-[#1C2026]">
                  <span className="font-mono font-semibold text-[#1F487E] tabular-nums">{room.capacity}</span>{' '}
                  мест · {room.equipmentSummary.join(', ') || 'Стандартное оснащение'}
                </div>
              </div>
            </div>

            {canToggleMaintenance && (
              <button
                type="button"
                disabled={saving}
                onClick={handleStatusToggle}
                className="min-h-[34px] rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-3.5 py-1.5 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
              >
                {room.status === 'active'
                  ? 'Перевести аудиторию на обслуживание'
                  : 'Вернуть аудиторию в эксплуатацию'}
              </button>
            )}
          </section>

          <section className="border-b border-[#D5D0C7] pb-6">
            <div className="mb-3 flex items-center gap-2">
              <CalendarBlank weight="regular" className="h-4 w-4 text-[#1F487E]" />
              <h3 className="text-sm font-semibold text-[#1C2026]">Расписание на сегодня</h3>
            </div>
            {scheduleSlots.length === 0 ? (
              <p className="text-xs text-[#5C626B]">Занятий на сегодня в этой аудитории нет.</p>
            ) : (
              <div className="divide-y divide-[#D5D0C7] rounded-md border border-[#D5D0C7] bg-[#EFECE6]/50">
                {scheduleSlots.map((slot) => {
                  const teacher = users.find((u) => u.id === slot.teacherId);
                  return (
                    <div
                      key={slot.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1C2026]">{slot.subject}</div>
                        <div className="mt-0.5 text-[#5C626B]">
                          {teacher?.fullName || 'Преподаватель'} · группа {slot.groupName}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono font-semibold text-[#1F487E] tabular-nums">
                          {slot.startTime}–{slot.endTime}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#5C626B]">
                          {slot.slotState === 'active'
                            ? 'Идёт сейчас'
                            : slot.slotState === 'completed'
                              ? 'Завершено'
                              : 'По плану'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench weight="regular" className="h-4 w-4 text-[#1F487E]" />
                <h3 className="text-sm font-semibold text-[#1C2026]">Заявки в АХЧ</h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenDefectModal(room.id)}
                className="text-xs font-semibold text-[#1F487E] hover:underline"
              >
                + Оформить заявку
              </button>
            </div>
            {defects.length === 0 ? (
              <p className="text-xs text-[#5C626B]">Открытых или прошлых заявок нет.</p>
            ) : (
              <div className="space-y-2.5">
                {defects.map((def) => (
                  <div
                    key={def.id}
                    className="rounded-md border border-[#D5D0C7] bg-[#EFECE6]/50 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1C2026]">{def.category}</span>
                      <span className="text-[#5C626B]">
                        {DEFECT_PRIORITY_LABELS[def.priority]} · {DEFECT_STATUS_LABELS[def.status]}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#1C2026]">{def.description}</p>
                    {def.photoUrl && (
                      <img
                        src={def.photoUrl}
                        alt={def.category}
                        referrerPolicy="no-referrer"
                        className="mt-2.5 aspect-[4/3] w-full rounded border border-[#D5D0C7] object-cover"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
