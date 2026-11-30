import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle,
  ClockCountdown,
  Plus,
  Wrench,
  X,
} from '@phosphor-icons/react';
import type {
  DefectReport,
  DefectStatus,
  Institution,
  Room,
  UserProfile,
} from '../../types/roomflow.ts';
import {
  DEFECT_PRIORITY_LABELS,
  DEFECT_STATUS_LABELS,
  formatDateTime,
} from '../../utils/formatters.ts';

interface DefectsViewProps {
  institutions: Institution[];
  rooms: Room[];
  users: UserProfile[];
  defects: DefectReport[];
  currentUser: UserProfile;
  onOpenCreateDefect: () => void;
  onUpdateDefect: (defectId: string, status: DefectStatus, resolutionNote?: string) => Promise<void>;
}

export const DefectsView: React.FC<DefectsViewProps> = ({
  institutions,
  rooms,
  users,
  defects,
  currentUser,
  onOpenCreateDefect,
  onUpdateDefect,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | DefectStatus>('all');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const instById = useMemo(() => new Map(institutions.map((i) => [i.id, i])), [institutions]);

  const filtered = useMemo(() => {
    return defects.filter((d) => statusFilter === 'all' || d.status === statusFilter);
  }, [defects, statusFilter]);

  const canResolve =
    currentUser.role === 'super_admin' ||
    currentUser.role === 'admin' ||
    currentUser.role === 'technician';

  const handleTransition = async (defect: DefectReport, nextStatus: DefectStatus) => {
    setBusyId(defect.id);
    try {
      await onUpdateDefect(
        defect.id,
        nextStatus,
        notesById[defect.id] ?? defect.resolutionNote ?? undefined,
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'Все заявки' },
              { id: 'open', label: 'Новые' },
              { id: 'in_progress', label: 'В работе' },
              { id: 'resolved', label: 'Устранены' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[32px] rounded px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-[#1E242B] text-white'
                  : 'text-[#5C626B] hover:bg-[#EAE7E1] hover:text-[#1C2026]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenCreateDefect}
          className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1F487E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#193B68] whitespace-nowrap shrink-0"
        >
          <Plus weight="regular" className="h-4 w-4" />
          Оформить заявку
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-6 py-12 text-center">
          <p className="text-sm text-[#5C626B]">Заявок с выбранным статусом не найдено.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((defect) => {
            const room = roomById.get(defect.roomId);
            const inst = instById.get(defect.institutionId);
            const reporter = userById.get(defect.reporterId);
            const assignee = defect.assigneeId ? userById.get(defect.assigneeId) : undefined;
            const hasImage = Boolean(defect.photoUrl) && !failedImages[defect.id];

            return (
              <div
                key={defect.id}
                className="flex flex-col justify-between overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5D0C7] bg-[#EFECE6] px-5 py-2.5 text-xs">
                    <div className="font-medium text-[#1C2026]">
                      <span>{inst?.shortName}</span>
                      <span className="mx-1.5 text-[#8B857A]" aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#1F487E]">
                        Ауд. {room?.number}
                      </span>
                      <span className="mx-1.5 text-[#8B857A]" aria-hidden="true">·</span>
                      <span className="font-mono text-[#5C626B] tabular-nums">
                        {formatDateTime(defect.createdAt)}
                      </span>
                    </div>

                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        defect.priority === 'critical'
                          ? 'border-[#A82828] bg-[#A82828] text-white'
                          : defect.priority === 'high'
                            ? 'border-[#9A6B21]/40 bg-[#F8F1E1] text-[#9A6B21]'
                            : 'border-[#D5D0C7] bg-[#F7F6F2] text-[#5C626B]'
                      }`}
                    >
                      {DEFECT_PRIORITY_LABELS[defect.priority]}
                    </span>
                  </div>

                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-base font-bold text-[#1C2026]">
                        {defect.category} — {room?.name}
                      </h3>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold">
                        {defect.status === 'resolved' ? (
                          <>
                            <CheckCircle weight="regular" className="h-4 w-4 text-[#1E6B4B]" />
                            <span className="text-[#1E6B4B]">
                              {DEFECT_STATUS_LABELS[defect.status]}
                            </span>
                          </>
                        ) : defect.status === 'in_progress' ? (
                          <>
                            <ClockCountdown weight="regular" className="h-4 w-4 text-[#9A6B21]" />
                            <span className="text-[#9A6B21]">
                              {DEFECT_STATUS_LABELS[defect.status]}
                            </span>
                          </>
                        ) : (
                          <>
                            <Wrench weight="regular" className="h-4 w-4 text-[#A82828]" />
                            <span className="text-[#A82828]">
                              {DEFECT_STATUS_LABELS[defect.status]}
                            </span>
                          </>
                        )}
                      </span>
                    </div>

                    <p className="mt-2 text-sm leading-relaxed text-[#1C2026]">
                      {defect.description}
                    </p>

                    {defect.photoUrl && (
                      <div className="mt-4">
                        {hasImage ? (
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(defect.photoUrl)}
                            className="group relative block w-full overflow-hidden rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 p-1"
                          >
                            <img
                              src={defect.photoUrl}
                              alt={`Неисправность: ${defect.category}, ауд. ${room?.number}`}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [defect.id]: true }))
                              }
                              className="aspect-[4/3] w-full rounded object-cover transition-opacity group-hover:opacity-90"
                            />
                          </button>
                        ) : (
                          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 text-[#5C626B]">
                            <Camera weight="regular" className="h-7 w-7 text-[#5C626B]" />
                            <span className="mt-2 text-xs font-medium">
                              {defect.category} · ауд. {room?.number}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-4 space-y-1 text-xs text-[#5C626B]">
                      <div>
                        Заявитель:{' '}
                        <span className="font-semibold text-[#1C2026]">
                          {reporter?.fullName || '—'}
                        </span>
                      </div>
                      <div>
                        Исполнитель:{' '}
                        <span className="font-semibold text-[#1C2026]">
                          {assignee ? assignee.fullName : 'Не назначен'}
                        </span>
                      </div>
                      {defect.resolutionNote && (
                        <div className="pt-1 font-medium text-[#1C2026]">
                          Заключение АХЧ: {defect.resolutionNote}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {canResolve && defect.status !== 'resolved' && (
                  <div className="space-y-3 border-t border-[#D5D0C7] bg-[#EFECE6]/60 px-5 py-4">
                    <input
                      type="text"
                      value={notesById[defect.id] ?? defect.resolutionNote ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [defect.id]: e.target.value }))
                      }
                      placeholder="Комментарий о выполненном ремонте или заказе комплектующих..."
                      className="w-full rounded-md border border-[#D5D0C7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:outline-none"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      {defect.status === 'open' && (
                        <button
                          type="button"
                          disabled={busyId === defect.id}
                          onClick={() => handleTransition(defect, 'in_progress')}
                          className="min-h-[32px] rounded-md border border-[#9A6B21]/40 bg-[#F8F1E1] px-3.5 py-1 text-xs font-semibold text-[#9A6B21] hover:bg-[#F2E5C7] disabled:opacity-50"
                        >
                          Принять в работу
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === defect.id}
                        onClick={() => handleTransition(defect, 'resolved')}
                        className="min-h-[32px] rounded-md bg-[#1E6B4B] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#18573D] disabled:opacity-50"
                      >
                        Отметить устранённой
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E242B]/85 p-4"
          onClick={() => setLightboxUrl(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-md border border-[#D5D0C7]/30 bg-[#1E242B] text-[#F4F2ED] hover:bg-white/10"
            aria-label="Закрыть просмотр"
          >
            <X weight="regular" className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Фотофиксация неисправности"
            referrerPolicy="no-referrer"
            className="max-h-[85vh] max-w-4xl rounded-lg border border-[#D5D0C7]/40 object-contain"
          />
        </div>
      )}
    </div>
  );
};
