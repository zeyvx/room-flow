import { html, useState } from '/vendor/react-runtime.js';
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
} from '../Icons.js';
import {
  DEFECT_PRIORITY_LABELS,
  DEFECT_STATUS_LABELS,
  KEY_STATUS_LABELS,
  ROOM_STATUS_LABELS,
  formatDateTime,
} from '../../utils/formatters.js';

export const RoomDetailDrawer = ({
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

  const handleResponsibleChange = async (teacherId) => {
    setSaving(true);
    try {
      await onUpdateRoom(room.id, {
        responsibleTeacherId: teacherId || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return html`
    <div className="fixed inset-0 z-40 flex justify-end bg-[#0F172A]/45 backdrop-blur-[2px]">
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
              ${institution?.shortName && html`<span>${institution.shortName}</span>`}
              ${institution?.shortName && html`<span aria-hidden="true">·</span>`}
              <span>${room.building}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">${room.floor} этаж</span>
              <span aria-hidden="true">·</span>
              <span>${room.type}</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-[#0F172A]">
              Аудитория <span className="font-mono text-[#1D4ED8]">${room.number}</span> — ${room.name}
            </h2>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Закрыть панель"
          >
            <${X} weight="regular" className="h-4 w-4 shrink-0" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          <section className="border-b border-[#E2E8F0] pb-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">Состояние ключа</h3>
              ${keyAsset &&
              html`
                <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                  ${keyAsset.code}
                </span>
              `}
            </div>

            ${keyAsset
              ? html`
                  <div className="space-y-3">
                    <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                          ${keyAsset.status === 'available' &&
                          html`<${CheckCircle} weight="duotone" className="h-4 w-4 shrink-0 text-[#059669]" />`}
                          ${(keyAsset.status === 'issued' || keyAsset.status === 'transferred') &&
                          html`<${Key} weight="duotone" className="h-4 w-4 shrink-0 text-[#D97706]" />`}
                          ${keyAsset.status === 'overdue' &&
                          html`<${WarningOctagon} weight="duotone" className="h-4 w-4 shrink-0 text-[#DC2626]" />`}
                          <span>${KEY_STATUS_LABELS[keyAsset.status]}</span>
                        </div>
                        <div className="mt-1 text-xs text-[#64748B]">
                          ${holder
                            ? `Держатель: ${holder.fullName} (${holder.telegramHandle})`
                            : 'Находится на вахте корпуса'}
                        </div>
                        ${keyAsset.expectedReturnAt &&
                        html`
                          <div className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
                            Плановый возврат: ${formatDateTime(keyAsset.expectedReturnAt)}
                          </div>
                        `}
                      </div>

                      ${canOperateKey &&
                      html`
                        <div className="flex flex-wrap gap-2">
                          ${keyAsset.status === 'available'
                            ? html`
                                <button
                                  type="button"
                                  onClick=${() => onOpenKeyAction('issue', keyAsset)}
                                  className="min-h-[40px] rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
                                >
                                  ${currentUser.role === 'teacher' ? 'Взять ключ' : 'Выдать ключ'}
                                </button>
                              `
                            : html`
                                <>
                                  <button
                                    type="button"
                                    onClick=${() => onOpenKeyAction('transfer', keyAsset)}
                                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] whitespace-nowrap"
                                  >
                                    <${ArrowsLeftRight}
                                      weight="regular"
                                      className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]"
                                    />
                                    <span>Передать</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick=${() => onOpenKeyAction('return', keyAsset)}
                                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#065F46] transition-colors hover:bg-[#D1FAE5] whitespace-nowrap"
                                  >
                                    <${ArrowUUpLeft} weight="regular" className="h-3.5 w-3.5 shrink-0" />
                                    <span>Возврат</span>
                                  </button>
                                </>
                              `}
                        </div>
                      `}
                    </div>

                    ${holder &&
                    canManageRoom &&
                    html`
                      <button
                        type="button"
                        onClick=${() => onSendReminder(room, holder)}
                        className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs font-semibold text-[#B45309] transition-colors hover:bg-[#FEF3C7]"
                      >
                        <${Bell} weight="regular" className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          Отправить напоминание о возврате (${holder.telegramHandle})
                        </span>
                      </button>
                    `}
                  </div>
                `
              : html`
                  <p className="text-xs text-[#64748B]">Ключ для данной аудитории не зарегистрирован.</p>
                `}
          </section>

          <section className="space-y-4 border-b border-[#E2E8F0] pb-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">Эксплуатация и ответственный</h3>
              <span
                className=${`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  room.status === 'active' ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              >
                <span
                  className=${`h-2 w-2 rounded-full ${
                    room.status === 'active' ? 'bg-[#059669]' : 'bg-[#DC2626]'
                  }`}
                ></span>
                ${ROOM_STATUS_LABELS[room.status]}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                  Ответственный преподаватель
                </label>
                ${canManageRoom
                  ? html`
                      <select
                        value=${room.responsibleTeacherId || ''}
                        disabled=${saving}
                        onChange=${(e) => handleResponsibleChange(e.target.value)}
                        className="min-h-[40px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      >
                        <option value="">Не назначен</option>
                        ${teachers.map(
                          (t) => html`
                            <option key=${t.id} value=${t.id}>${t.fullName}</option>
                          `,
                        )}
                      </select>
                    `
                  : html`
                      <div className="text-sm text-[#0F172A]">
                        ${responsible
                          ? `${responsible.fullName} (${responsible.telegramHandle})`
                          : 'Не назначен'}
                      </div>
                    `}
              </div>

              <div>
                <div className="mb-1.5 text-xs font-medium text-[#64748B]">
                  Вместимость и оснащение
                </div>
                <div className="text-xs leading-relaxed text-[#0F172A]">
                  <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                    ${room.capacity}
                  </span>{' '}
                  мест · ${room.equipmentSummary.join(', ') || 'Стандартное оснащение'}
                </div>
              </div>
            </div>

            ${canToggleMaintenance &&
            html`
              <button
                type="button"
                disabled=${saving}
                onClick=${handleStatusToggle}
                className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
              >
                ${room.status === 'active'
                  ? 'Перевести аудиторию на обслуживание'
                  : 'Вернуть аудиторию в эксплуатацию'}
              </button>
            `}
          </section>

          <section className="border-b border-[#E2E8F0] pb-6">
            <div className="mb-3 flex items-center gap-2">
              <${CalendarBlank} weight="duotone" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">Расписание на сегодня</h3>
            </div>
            ${scheduleSlots.length === 0
              ? html`<p className="text-xs text-[#64748B]">Занятий на сегодня в этой аудитории нет.</p>`
              : html`
                  <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
                    ${scheduleSlots.map((slot) => {
                      const teacher = users.find((u) => u.id === slot.teacherId);
                      return html`
                        <div
                          key=${slot.id}
                          className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A]">${slot.subject}</div>
                            <div className="mt-0.5 text-[#64748B]">
                              ${teacher?.fullName || 'Преподаватель'} · группа ${slot.groupName}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                              ${slot.startTime}–${slot.endTime}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#64748B]">
                              ${slot.slotState === 'active'
                                ? 'Идёт сейчас'
                                : slot.slotState === 'completed'
                                  ? 'Завершено'
                                  : 'По плану'}
                            </div>
                          </div>
                        </div>
                      `;
                    })}
                  </div>
                `}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <${Wrench} weight="duotone" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0F172A]">Заявки в АХЧ</h3>
              </div>
              <button
                type="button"
                onClick=${() => onOpenDefectModal(room.id)}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                + Оформить заявку
              </button>
            </div>
            ${defects.length === 0
              ? html`<p className="text-xs text-[#64748B]">Открытых или прошлых заявок нет.</p>`
              : html`
                  <div className="space-y-2.5">
                    ${defects.map(
                      (def) => html`
                        <div
                          key=${def.id}
                          className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F172A]">${def.category}</span>
                            <span className="text-[#64748B]">
                              ${DEFECT_PRIORITY_LABELS[def.priority]} · ${DEFECT_STATUS_LABELS[def.status]}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[#334155]">${def.description}</p>
                          ${def.photoUrl &&
                          html`
                            <img
                              src=${def.photoUrl}
                              alt=${def.category}
                              referrerPolicy="no-referrer"
                              className="mt-2.5 aspect-[4/3] w-full rounded-xl border border-[#E2E8F0] object-cover"
                            />
                          `}
                        </div>
                      `,
                    )}
                  </div>
                `}
          </section>
        </div>
      </div>
    </div>
  `;
};
