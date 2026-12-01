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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="key-modal-title"
    >
      <div className="pb-safe max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              {mode === 'issue' && <Key weight="duotone" className="h-4 w-4 shrink-0" />}
              {mode === 'transfer' && (
                <ArrowsLeftRight weight="duotone" className="h-4 w-4 shrink-0" />
              )}
              {mode === 'return' && <ArrowUUpLeft weight="duotone" className="h-4 w-4 shrink-0" />}
            </div>
            <h2
              id="key-modal-title"
              className="font-display text-base font-bold text-[#0F172A]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Закрыть"
          >
            <X weight="regular" className="h-4 w-4 shrink-0" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm">
            <div className="font-display font-bold text-[#0F172A]">
              {room ? `Аудитория ${room.number} — ${room.name}` : keyAsset.label}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
              <span className="font-mono font-semibold text-[#1D4ED8]">{keyAsset.code}</span>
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
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                {mode === 'issue' ? 'Получатель ключа' : 'Передаётся сотруднику'}
              </label>
              {currentUser.role === 'teacher' && mode === 'issue' ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold text-[#0F172A]">
                  {currentUser.fullName} ({currentUser.telegramHandle})
                </div>
              ) : (
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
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
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                Регламентный срок возврата
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: '45 мин', val: 45 },
                  { label: '1.5 часа', val: 90 },
                  { label: '3 часа', val: 180 },
                  { label: 'До конца дня', val: 360 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setExpectedMinutes(opt.val)}
                    className={`min-h-[42px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      expectedMinutes === opt.val
                        ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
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
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50 whitespace-nowrap ${
                mode === 'return'
                  ? 'bg-[#059669] hover:bg-[#047857]'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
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
