import React, { useEffect, useState } from 'react';
import { Buildings, X } from '@phosphor-icons/react';
import type { Institution, RoomType, UserProfile } from '../../types/roomflow.ts';

interface RoomCreateModalProps {
  institutions: Institution[];
  selectedInstitutionId: string;
  teachers: UserProfile[];
  onClose: () => void;
  onGoToAccess?: () => void;
  onCreate: (payload: {
    institutionId: string;
    number: string;
    name: string;
    building: string;
    floor: number;
    capacity: number;
    type: RoomType;
    responsibleTeacherId: string | null;
    equipmentSummary: string[];
  }) => Promise<void>;
}

const ROOM_TYPES: RoomType[] = [
  'Учебный класс',
  'Компьютерный класс',
  'Лекционная',
  'Лаборатория',
  'Мастерская',
];

export const RoomCreateModal: React.FC<RoomCreateModalProps> = ({
  institutions,
  selectedInstitutionId,
  teachers,
  onClose,
  onGoToAccess,
  onCreate,
}) => {
  const defaultInstId =
    selectedInstitutionId !== 'all' ? selectedInstitutionId : institutions[0]?.id || '';
  const initialInst = institutions.find((i) => i.id === defaultInstId);

  const [institutionId, setInstitutionId] = useState(defaultInstId);
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const [building, setBuilding] = useState(initialInst?.building || 'Корпус А');
  const [floor, setFloor] = useState(2);
  const [capacity, setCapacity] = useState(26);
  const [type, setType] = useState<RoomType>('Учебный класс');
  const [responsibleTeacherId, setResponsibleTeacherId] = useState<string>('');
  const [equipmentText, setEquipmentText] = useState('Проектор, Маркерная доска');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!institutions.some((i) => i.id === institutionId)) {
      const next =
        (selectedInstitutionId !== 'all' &&
          institutions.find((i) => i.id === selectedInstitutionId)) ||
        institutions[0];
      setInstitutionId(next?.id || '');
      if (next) setBuilding(next.building);
    }
  }, [institutions, institutionId, selectedInstitutionId]);

  const handleInstChange = (newId: string) => {
    setInstitutionId(newId);
    const inst = institutions.find((i) => i.id === newId);
    if (inst) setBuilding(inst.building);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        institutionId,
        number,
        name,
        building,
        floor,
        capacity,
        type,
        responsibleTeacherId: responsibleTeacherId || null,
        equipmentSummary: equipmentText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось зарегистрировать аудиторию');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E242B]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-create-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] text-[#1C2026] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D5D0C7] bg-[#1E242B] px-6 py-4 text-[#F4F2ED]">
          <div className="flex items-center gap-3">
            <Buildings weight="regular" className="h-5 w-5 text-[#C89B4B]" />
            <h2
              id="room-create-title"
              className="font-display text-base font-bold text-white"
            >
              Регистрация аудитории и ключа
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
          {institutions.length === 0 ? (
            <div className="rounded-md border border-[#9A6B21]/35 bg-[#F8F1E1] p-4 text-xs text-[#1C2026]">
              <p className="font-semibold text-[#9A6B21]">
                Сначала создайте хотя бы один учебный корпус
              </p>
              <p className="mt-1 leading-relaxed text-[#5C626B]">
                Аудитории и ключи привязываются к корпусу. Перейдите в раздел «Корпуса и доступ» и добавьте корпус.
              </p>
              {onGoToAccess && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToAccess();
                  }}
                  className="mt-3 min-h-[32px] rounded-md bg-[#1F487E] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#193B68]"
                >
                  Перейти в «Корпуса и доступ»
                </button>
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                Учебный корпус
              </label>
              <select
                value={institutionId}
                onChange={(e) => handleInstChange(e.target.value)}
                disabled={institutions.length === 0}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none disabled:opacity-60"
                required
              >
                {institutions.length === 0 ? (
                  <option value="">Корпусов пока нет</option>
                ) : (
                  institutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.shortName}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                Номер аудитории
              </label>
              <input
                type="text"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="Например: 312"
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-sm font-semibold text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Наименование</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Аудитория системного программирования"
              className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                Здание / Крыло
              </label>
              <input
                type="text"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Этаж</label>
              <input
                type="number"
                min={1}
                max={12}
                value={floor}
                onChange={(e) => setFloor(Number(e.target.value))}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-sm font-semibold text-[#1C2026] tabular-nums focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">Мест</label>
              <input
                type="number"
                min={1}
                max={300}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 font-mono text-sm font-semibold text-[#1C2026] tabular-nums focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                Тип помещения
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as RoomType)}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              >
                {ROOM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
                Ответственный преподаватель
              </label>
              <select
                value={responsibleTeacherId}
                onChange={(e) => setResponsibleTeacherId(e.target.value)}
                className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
              >
                <option value="">Не назначен</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C626B]">
              Оснащение (через запятую)
            </label>
            <input
              type="text"
              value={equipmentText}
              onChange={(e) => setEquipmentText(e.target.value)}
              className="w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-2 text-sm text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
            />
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
              disabled={submitting || institutions.length === 0 || !institutionId}
              className="min-h-[36px] rounded-md bg-[#1F487E] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#193B68] disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Сохранение...' : 'Зарегистрировать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
