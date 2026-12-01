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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-create-title"
    >
      <div className="pb-safe max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              <Buildings weight="duotone" className="h-4 w-4 shrink-0" />
            </div>
            <h2
              id="room-create-title"
              className="font-display text-base font-bold text-[#0F172A]"
            >
              Регистрация аудитории и ключа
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
          {institutions.length === 0 ? (
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#0F172A]">
              <p className="font-semibold text-[#B45309]">
                Сначала создайте хотя бы один учебный корпус
              </p>
              <p className="mt-1 leading-relaxed text-[#64748B]">
                Аудитории и ключи привязываются к корпусу. Перейдите в раздел «Корпуса и доступ» и добавьте корпус.
              </p>
              {onGoToAccess && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToAccess();
                  }}
                  className="mt-3 min-h-[38px] rounded-xl bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  Перейти в «Корпуса и доступ»
                </button>
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                Учебный корпус
              </label>
              <select
                value={institutionId}
                onChange={(e) => handleInstChange(e.target.value)}
                disabled={institutions.length === 0}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none disabled:opacity-60"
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
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                Номер аудитории
              </label>
              <input
                type="text"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="Например: 312"
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 font-mono text-sm font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Наименование</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Аудитория системного программирования"
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                Здание / Крыло
              </label>
              <input
                type="text"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:col-span-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Этаж</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={floor}
                  onChange={(e) => setFloor(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 font-mono text-sm font-semibold text-[#0F172A] tabular-nums focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#64748B]">Мест</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 font-mono text-sm font-semibold text-[#0F172A] tabular-nums focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                Тип помещения
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as RoomType)}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                {ROOM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
                Ответственный преподаватель
              </label>
              <select
                value={responsibleTeacherId}
                onChange={(e) => setResponsibleTeacherId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-medium text-[#64748B]">
              Оснащение (через запятую)
            </label>
            <input
              type="text"
              value={equipmentText}
              onChange={(e) => setEquipmentText(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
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
              disabled={submitting || institutions.length === 0 || !institutionId}
              className="min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Сохранение...' : 'Зарегистрировать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
