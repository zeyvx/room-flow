import { html, useEffect, useMemo, useState } from '/vendor/react-runtime.js';
import { BellRinging, Check, PaperPlaneTilt } from '../Icons.js';
import { formatDateTime } from '../../utils/formatters.js';

export const NotificationsView = ({
  institutions,
  selectedInstitutionId,
  rooms,
  users,
  notifications,
  currentUser,
  onMarkRead,
  onMarkAllRead,
  onCreateReminder,
}) => {
  const defaultInst =
    selectedInstitutionId !== 'all' ? selectedInstitutionId : institutions[0]?.id || '';
  const recipients = useMemo(
    () => users.filter((u) => u.active && u.id !== currentUser.id),
    [users, currentUser.id],
  );

  const [recipientUserId, setRecipientUserId] = useState(recipients[0]?.id || '');
  const [roomId, setRoomId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!recipients.some((u) => u.id === recipientUserId)) {
      setRecipientUserId(recipients[0]?.id || '');
    }
  }, [recipients, recipientUserId]);

  const canSendReminders = currentUser.role === 'super_admin' || currentUser.role === 'admin';
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!recipientUserId || !title.trim() || !message.trim()) return;
    setSending(true);
    try {
      const selectedRoom = rooms.find((r) => r.id === roomId);
      const instId =
        selectedRoom?.institutionId ||
        (selectedInstitutionId !== 'all' ? selectedInstitutionId : defaultInst);
      await onCreateReminder({
        institutionId: instId,
        recipientUserId,
        roomId: roomId || null,
        title,
        message,
      });
      setTitle('');
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  return html`
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <div className="space-y-4 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-[#0F172A]">
            <${BellRinging} weight="regular" className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
            <span>Журнал уведомлений и поручений</span>
          </div>
          <button
            type="button"
            onClick=${onMarkAllRead}
            className="min-h-[36px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            Прочитать все
          </button>
        </div>

        <div className="divide-y divide-[#F1F5F9] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          ${notifications.length === 0
            ? html`
                <div className="px-6 py-12 text-center text-sm text-[#64748B]">
                  Новых уведомлений нет.
                </div>
              `
            : notifications.map((ntf) => {
                const recipient = ntf.recipientUserId
                  ? userById.get(ntf.recipientUserId)
                  : undefined;
                const room = ntf.roomId ? roomById.get(ntf.roomId) : undefined;
                return html`
                  <div
                    key=${ntf.id}
                    className=${`flex items-start justify-between gap-4 px-5 py-4 ${
                      ntf.read ? 'bg-[#F8FAFC] opacity-75' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <span
                          className=${`font-semibold ${
                            ntf.kind === 'overdue_key'
                              ? 'text-[#BE123C]'
                              : ntf.kind === 'defect_alert'
                                ? 'text-[#B45309]'
                                : 'text-[#0F766E]'
                          }`}
                        >
                          ${ntf.kind === 'overdue_key'
                            ? 'Просрочка возврата'
                            : ntf.kind === 'defect_alert'
                              ? 'Заявка АХЧ'
                              : ntf.kind === 'key_handoff'
                                ? 'Передача ключа'
                                : 'Уведомление'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          ${formatDateTime(ntf.createdAt)}
                        </span>
                        ${room &&
                        html`
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-[#1D4ED8]">
                              Ауд. ${room.number}
                            </span>
                          </>
                        `}
                        ${recipient &&
                        html`
                          <>
                            <span aria-hidden="true">·</span>
                            <span>${recipient.fullName}</span>
                          </>
                        `}
                      </div>
                      <h4 className="mt-1.5 font-display text-sm font-bold text-[#0F172A]">
                        ${ntf.title}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569]">${ntf.message}</p>
                    </div>

                    ${!ntf.read &&
                    html`
                      <button
                        type="button"
                        onClick=${() => onMarkRead(ntf.id)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] hover:bg-[#D1FAE5]"
                        title="Отметить прочитанным"
                        aria-label="Отметить прочитанным"
                      >
                        <${Check} weight="bold" className="h-4 w-4 shrink-0" />
                      </button>
                    `}
                  </div>
                `;
              })}
        </div>
      </div>

      <div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            Направить уведомление
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
            Сообщение появится в Mini App сотрудника и отправится через Python Telegram-бота.
          </p>

          ${canSendReminders
            ? recipients.length === 0
              ? html`
                  <div className="mt-4 rounded-xl bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#64748B]">
                    Нет других активных сотрудников для отправки уведомления. Добавьте пользователя в разделе «Корпуса и доступ».
                  </div>
                `
              : html`
                  <form onSubmit=${handleSend} className="mt-4 space-y-3.5">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                        Получатель
                      </label>
                      <select
                        value=${recipientUserId}
                        onChange=${(e) => setRecipientUserId(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                        required
                      >
                        ${recipients.map(
                          (u) => html`
                            <option key=${u.id} value=${u.id}>
                              ${u.fullName} (${u.telegramHandle})
                            </option>
                          `,
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                        Аудитория (при необходимости)
                      </label>
                      <select
                        value=${roomId}
                        onChange=${(e) => setRoomId(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      >
                        <option value="">Без привязки к аудитории</option>
                        ${rooms.map(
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
                        Тема уведомления
                      </label>
                      <input
                        type="text"
                        value=${title}
                        onChange=${(e) => setTitle(e.target.value)}
                        placeholder="Например: Возврат ключа до закрытия корпуса"
                        className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                        Текст сообщения
                      </label>
                      <textarea
                        rows=${3}
                        value=${message}
                        onChange=${(e) => setMessage(e.target.value)}
                        placeholder="Просим сдать связку ключей на вахту до 18:00..."
                        className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                        required
                      ></textarea>
                    </div>
                    <button
                      type="submit"
                      disabled=${sending || !recipientUserId}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                    >
                      <${PaperPlaneTilt} weight="regular" className="h-4 w-4 shrink-0" />
                      <span>${sending ? 'Отправка...' : 'Отправить уведомление'}</span>
                    </button>
                  </form>
                `
            : html`
                <p className="mt-4 text-xs text-[#64748B]">
                  Отправка служебных уведомлений доступна администратору корпуса и руководителю.
                </p>
              `}
        </div>
      </div>
    </div>
  `;
};
