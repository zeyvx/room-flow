import React, { useEffect, useMemo, useState } from 'react';
import { BellRinging, Check, PaperPlaneTilt } from '@phosphor-icons/react';
import type {
  Institution,
  NotificationItem,
  Room,
  UserProfile,
} from '../../types/roomflow.ts';
import { formatDateTime } from '../../utils/formatters.ts';

interface NotificationsViewProps {
  institutions: Institution[];
  selectedInstitutionId: string;
  rooms: Room[];
  users: UserProfile[];
  notifications: NotificationItem[];
  currentUser: UserProfile;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onCreateReminder: (payload: {
    institutionId: string;
    recipientUserId: string;
    roomId?: string | null;
    title: string;
    message: string;
  }) => Promise<void>;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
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

  const handleSend = async (e: React.FormEvent) => {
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

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <div className="space-y-4 xl:col-span-2">
        <div className="flex items-center justify-between rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-4 py-3">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-[#1C2026]">
            <BellRinging weight="regular" className="h-4 w-4 text-[#1F487E]" />
            <span>Журнал уведомлений и поручений</span>
          </div>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="min-h-[30px] rounded border border-[#B8B2A6] bg-[#F7F6F2] px-3 py-1 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
          >
            Отметить все прочитанными
          </button>
        </div>

        <div className="divide-y divide-[#D5D0C7] overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
          {notifications.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#5C626B]">
              Новых уведомлений нет.
            </div>
          ) : (
            notifications.map((ntf) => {
              const recipient = ntf.recipientUserId
                ? userById.get(ntf.recipientUserId)
                : undefined;
              const room = ntf.roomId ? roomById.get(ntf.roomId) : undefined;
              return (
                <div
                  key={ntf.id}
                  className={`flex items-start justify-between gap-4 px-5 py-4 ${
                    ntf.read ? 'bg-[#EAE7E1]/40 opacity-75' : 'bg-[#F7F6F2]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C626B]">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                          ntf.kind === 'overdue_key'
                            ? 'border-[#A82828]/30 bg-[#F9EAEA] text-[#A82828]'
                            : ntf.kind === 'defect_alert'
                              ? 'border-[#9A6B21]/30 bg-[#F8F1E1] text-[#9A6B21]'
                              : 'border-[#1E6B4B]/30 bg-[#EAF4EF] text-[#1E6B4B]'
                        }`}
                      >
                        {ntf.kind === 'overdue_key'
                          ? 'Просрочка возврата'
                          : ntf.kind === 'defect_alert'
                            ? 'Заявка АХЧ'
                            : ntf.kind === 'key_handoff'
                              ? 'Передача ключа'
                              : 'Уведомление'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatDateTime(ntf.createdAt)}
                      </span>
                      {room && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#1F487E]">
                            Ауд. {room.number}
                          </span>
                        </>
                      )}
                      {recipient && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Получатель: {recipient.fullName}</span>
                        </>
                      )}
                    </div>
                    <h4 className="mt-1.5 font-display text-sm font-bold text-[#1C2026]">
                      {ntf.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#5C626B]">{ntf.message}</p>
                  </div>

                  {!ntf.read && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(ntf.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#1E6B4B]/30 bg-[#EAF4EF] text-[#1E6B4B] hover:bg-[#DCECE4]"
                      title="Отметить прочитанным"
                    >
                      <Check weight="regular" className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div>
        <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-5">
          <h3 className="font-display text-sm font-bold text-[#1C2026]">
            Направить уведомление
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#5C626B]">
            Служебное уведомление отобразится у сотрудника в мобильном терминале и сохранится в журнале.
          </p>

          {canSendReminders ? (
            recipients.length === 0 ? (
              <div className="mt-4 rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 p-3.5 text-xs leading-relaxed text-[#5C626B]">
                Нет других активных сотрудников для отправки уведомления. Добавьте пользователя в разделе «Корпуса и доступ».
              </div>
            ) : (
            <form onSubmit={handleSend} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Получатель
                </label>
                <select
                  value={recipientUserId}
                  onChange={(e) => setRecipientUserId(e.target.value)}
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  required
                >
                  {recipients.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.telegramHandle})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Аудитория (при необходимости)
                </label>
                <select
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                >
                  <option value="">Без привязки к аудитории</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      Ауд. {r.number} — {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Тема уведомления
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Например: Возврат ключа до закрытия корпуса"
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                  Текст сообщения
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Просим сдать связку ключей на вахту до 18:00..."
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={sending || !recipientUserId}
                className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-md bg-[#1F487E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#193B68] disabled:opacity-50"
              >
                <PaperPlaneTilt weight="regular" className="h-4 w-4" />
                {sending ? 'Отправка...' : 'Отправить уведомление'}
              </button>
            </form>
            )
          ) : (
            <p className="mt-4 text-xs text-[#5C626B]">
              Отправка служебных уведомлений доступна администратору корпуса и руководителю.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
