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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E242B]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="defect-create-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D5D0C7] bg-[#1E242B] px-6 py-4 text-[#F4F2ED]">
          <div className="flex items-center gap-3">
            <Wrench weight="regular" className="h-5 w-5 text-[#C89B4B]" />
            <h2
              id="defect-create-title"
              className="font-display text-base font-bold text-white"
            >
              Регистрация заявки в АХЧ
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

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {rooms.length === 0 && (
            <div className="rounded-md border border-[#9A6B21]/35 bg-[#F8F1E1] px-3.5 py-2.5 text-xs text-[#9A6B21]">
              Сначала зарегистрируйте хотя бы одну аудиторию, чтобы оформить заявку в АХЧ.
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Аудитория</label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                disabled={rooms.length === 0}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none disabled:opacity-60"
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
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                Категория неисправности
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DefectCategory)}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Приоритет</label>
            <div className="grid grid-cols-4 gap-2">
              {PRIORITIES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setPriority(p.value)}
                  className={`min-h-[36px] rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    priority === p.value
                      ? 'border-[#1F487E] bg-[#1F487E] text-white'
                      : 'border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#1C2026] hover:border-[#B8B2A6]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
              Описание неисправности
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Укажите характер поломки, местоположение оборудования и влияние на учебный процесс..."
              className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3.5 py-2.5 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              required
              minLength={5}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
              Фотофиксация (JPEG / PNG / WebP)
            </label>
            {photoDataUrl ? (
              <div className="relative overflow-hidden rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60">
                <img
                  src={photoDataUrl}
                  alt="Предпросмотр неисправности"
                  className="aspect-[4/3] w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(null)}
                  className="absolute top-2 right-2 rounded border border-[#D5D0C7] bg-[#F7F6F2] px-3 py-1 text-xs font-semibold text-[#1C2026] hover:bg-[#EAE7E1]"
                >
                  Удалить фото
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[#B8B2A6] bg-[#EAE7E1]/50 px-4 py-6 text-center transition-colors hover:border-[#1F487E] hover:bg-[#EFECE6]">
                <div className="flex items-center gap-2 text-[#1F487E]">
                  <Camera weight="regular" className="h-5 w-5" />
                  <UploadSimple weight="regular" className="h-4 w-4" />
                </div>
                <span className="text-xs font-semibold text-[#1C2026]">
                  Прикрепить фото неисправности
                </span>
                <span className="text-[11px] text-[#5C626B]">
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
            <div className="rounded-md border border-[#A82828]/40 bg-[#F9EAEA] px-3 py-2 text-xs font-semibold text-[#A82828]">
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
              disabled={submitting || rooms.length === 0 || !roomId}
              className="min-h-[36px] rounded-md bg-[#1F487E] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#193B68] disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Отправка...' : 'Направить в АХЧ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
