import React, { useEffect, useState } from 'react';
import { Camera, UploadSimple, Wrench, X } from '@phosphor-icons/react';
import type { DefectCategory, DefectPriority, Room } from '../../types/roomflow.ts';
import { readImageFileAsDataUrl } from '../../utils/formatters.ts';

interface DefectCreateModalProps {
  rooms: Room[];
  defaultRoomId?: string;
  onClose: () => void;
  onSubmit: (payload: {
    roomId: string;
    category: DefectCategory;
    priority: DefectPriority;
    description: string;
    photoDataUrl?: string | null;
  }) => Promise<void>;
}

const CATEGORIES: DefectCategory[] = [
  'Проектор',
  'Компьютер / ПК',
  'Интерактивная доска',
  'Замок / Дверь',
  'Кондиционер',
  'Электропитание',
  'Другое',
];

const PRIORITIES: { value: DefectPriority; label: string }[] = [
  { value: 'low', label: 'Низкий' },
  { value: 'medium', label: 'Средний' },
  { value: 'high', label: 'Высокий' },
  { value: 'critical', label: 'Критический' },
];

export const DefectCreateModal: React.FC<DefectCreateModalProps> = ({
  rooms,
  defaultRoomId,
  onClose,
  onSubmit,
}) => {
  const [roomId, setRoomId] = useState(defaultRoomId || rooms[0]?.id || '');
  const [category, setCategory] = useState<DefectCategory>('Проектор');
  const [priority, setPriority] = useState<DefectPriority>('high');
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!rooms.some((r) => r.id === roomId)) {
      setRoomId(defaultRoomId || rooms[0]?.id || '');
    }
  }, [rooms, roomId, defaultRoomId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setPhotoDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить изображение');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        roomId,
        category,
        priority,
        description,
        photoDataUrl,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось зарегистрировать заявку');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="defect-create-title"
    >
      <div className="pb-safe max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              <Wrench weight="duotone" className="h-4 w-4 shrink-0" />
            </div>
            <h2
              id="defect-create-title"
              className="font-display text-base font-bold text-[#0F172A]"
            >
              Регистрация заявки в АХЧ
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
          {rooms.length === 0 && (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#B45309]">
              Сначала зарегистрируйте хотя бы одну аудиторию, чтобы оформить заявку в АХЧ.
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Аудитория</label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                disabled={rooms.length === 0}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none disabled:opacity-60"
                required
              >
                {rooms.length === 0 ? (
                  <option value="">Нет аудиторий</option>
                ) : (
                  rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      Ауд. {r.number} — {r.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                Категория неисправности
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DefectCategory)}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Приоритет</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRIORITIES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setPriority(p.value)}
                  className={`min-h-[42px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    priority === p.value
                      ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
              Описание неисправности
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Укажите характер поломки, местоположение оборудования и влияние на учебный процесс..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              required
              minLength={5}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
              Фотофиксация (JPEG / PNG / WebP)
            </label>
            {photoDataUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                <img
                  src={photoDataUrl}
                  alt="Предпросмотр неисправности"
                  className="aspect-[4/3] w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(null)}
                  className="absolute top-2 right-2 min-h-[36px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] shadow-sm hover:bg-[#F8FAFC]"
                >
                  Удалить фото
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center transition-colors hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40">
                <div className="flex items-center gap-2 text-[#1D4ED8]">
                  <Camera weight="duotone" className="h-5 w-5 shrink-0" />
                  <UploadSimple weight="regular" className="h-4 w-4 shrink-0" />
                </div>
                <span className="text-xs font-semibold text-[#0F172A]">
                  Прикрепить фото неисправности
                </span>
                <span className="text-[11px] text-[#64748B]">
                  До 5 МБ · автоматическое сжатие
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            )}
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
              disabled={submitting || rooms.length === 0 || !roomId}
              className="min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Отправка...' : 'Направить в АХЧ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
