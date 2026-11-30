import React, { useState } from 'react';
import { ArrowUUpLeft, ArrowsLeftRight, Key, X } from '@phosphor-icons/react';
import type { KeyAsset, Room, UserProfile } from '../../types/roomflow.ts';
import { ROLE_LABELS } from '../../utils/formatters.ts';

export type KeyModalMode = 'issue' | 'transfer' | 'return';

interface KeyActionModalProps {
  mode: KeyModalMode;
  keyAsset: KeyAsset;
  room: Room | undefined;
  users: UserProfile[];
  currentUser: UserProfile;
  onClose: () => void;
  onSubmitIssue: (keyId: string, holderId: string, expectedMinutes: number, note: string) => Promise<void>;
  onSubmitTransfer: (keyId: string, toUserId: string, note: string) => Promise<void>;
  onSubmitReturn: (keyId: string, note: string) => Promise<void>;
}

export const KeyActionModal: React.FC<KeyActionModalProps> = ({
  mode,
  keyAsset,
  room,
  users,
  currentUser,
  onClose,
  onSubmitIssue,
  onSubmitTransfer,
  onSubmitReturn,
}) => {
  const eligibleRecipients = users.filter(
    (u) =>
      u.active &&
      u.id !== keyAsset.holderId &&
      u.institutionIds.includes(keyAsset.institutionId) &&
      (u.role === 'teacher' || u.role === 'technician' || u.role === 'admin'),
  );

  const defaultIssueHolder =
    currentUser.role === 'teacher'
      ? currentUser.id
      : room?.responsibleTeacherId && eligibleRecipients.some((u) => u.id === room.responsibleTeacherId)
        ? room.responsibleTeacherId
        : eligibleRecipients[0]?.id || currentUser.id;

  const [selectedUserId, setSelectedUserId] = useState<string>(
    mode === 'issue' ? defaultIssueHolder : eligibleRecipients[0]?.id || '',
  );
  const [expectedMinutes, setExpectedMinutes] = useState<number>(90);
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentHolder = users.find((u) => u.id === keyAsset.holderId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'issue') {
        await onSubmitIssue(keyAsset.id, selectedUserId, expectedMinutes, note);
      } else if (mode === 'transfer') {
        if (!selectedUserId) {
          throw new Error('Выберите получателя');
        }
        await onSubmitTransfer(keyAsset.id, selectedUserId, note);
      } else {
        await onSubmitReturn(keyAsset.id, note);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить операцию');
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'issue'
      ? `Выдача ключа ${keyAsset.code}`
      : mode === 'transfer'
        ? `Передача ключа ${keyAsset.code}`
        : `Приём ключа ${keyAsset.code} на вахту`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E242B]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="key-modal-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D5D0C7] bg-[#1E242B] px-6 py-4 text-[#F4F2ED]">
          <div className="flex items-center gap-3">
            {mode === 'issue' && <Key weight="regular" className="h-5 w-5 text-[#C89B4B]" />}
            {mode === 'transfer' && <ArrowsLeftRight weight="regular" className="h-5 w-5 text-[#C89B4B]" />}
            {mode === 'return' && <ArrowUUpLeft weight="regular" className="h-5 w-5 text-[#C89B4B]" />}
            <h2
              id="key-modal-title"
              className="font-display text-base font-bold text-white"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded text-[#A4ABB5] hover:bg-white/10 hover:text-white"
            aria-label="Закрыть"
          >
            <X weight="regular" className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="rounded-md border border-[#D5D0C7] bg-[#EFECE6] px-4 py-3 text-sm">
            <div className="font-display font-bold text-[#1C2026]">
              {room ? `Аудитория ${room.number} — ${room.name}` : keyAsset.label}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5C626B]">
              <span className="font-mono font-semibold text-[#1F487E]">{keyAsset.code}</span>
              <span aria-hidden="true">·</span>
              <span>{keyAsset.label}</span>
              {currentHolder && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Держатель: {currentHolder.fullName}</span>
                </>
              )}
            </div>
          </div>

          {mode !== 'return' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                {mode === 'issue' ? 'Получатель ключа' : 'Передаётся сотруднику'}
              </label>
              {currentUser.role === 'teacher' && mode === 'issue' ? (
                <div className="rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3.5 py-2 text-sm font-semibold text-[#1C2026]">
                  {currentUser.fullName} ({currentUser.telegramHandle})
                </div>
              ) : (
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3.5 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                  required
                >
                  {eligibleRecipients.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} — {ROLE_LABELS[u.role]} ({u.telegramHandle})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {mode === 'issue' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                Регламентный срок возврата
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: '45 мин', val: 45 },
                  { label: '1.5 часа', val: 90 },
                  { label: '3 часа', val: 180 },
                  { label: 'До конца смены', val: 360 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setExpectedMinutes(opt.val)}
                    className={`min-h-[36px] rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      expectedMinutes === opt.val
                        ? 'border-[#1F487E] bg-[#1F487E] text-white'
                        : 'border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#1C2026] hover:border-[#B8B2A6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
              Примечание для журнала
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                mode === 'issue'
                  ? 'Например: проведение занятия в гр. ИТ-204'
                  : mode === 'transfer'
                    ? 'Например: передано на перерыве для следующей пары'
                    : 'Например: замечаний нет, комплект полный'
              }
              className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3.5 py-2 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3.5 py-2 text-xs font-semibold text-[#A82828]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#D5D0C7] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] rounded-md border border-[#B8B2A6] bg-[#F7F6F2] px-4 py-1.5 text-sm font-semibold text-[#1C2026] hover:bg-[#EAE7E1] whitespace-nowrap"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`min-h-[36px] rounded-md px-5 py-1.5 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap ${
                mode === 'return'
                  ? 'bg-[#1E6B4B] hover:bg-[#18573D]'
                  : 'bg-[#1F487E] hover:bg-[#193B68]'
              }`}
            >
              {submitting
                ? 'Выполнение...'
                : mode === 'issue'
                  ? 'Подтвердить выдачу'
                  : mode === 'transfer'
                    ? 'Подтвердить передачу'
                    : 'Принять на вахту'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
