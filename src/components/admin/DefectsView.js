import { html, useMemo, useState } from '/vendor/react-runtime.js';
import {
  Camera,
  CheckCircle,
  ClockCountdown,
  Plus,
  Wrench,
  X,
} from '../Icons.js';
import {
  DEFECT_PRIORITY_LABELS,
  DEFECT_STATUS_LABELS,
  formatDateTime,
} from '../../utils/formatters.js';

export const DefectsView = ({
  institutions,
  rooms,
  users,
  defects,
  currentUser,
  onOpenCreateDefect,
  onUpdateDefect,
}) => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [notesById, setNotesById] = useState({});
  const [failedImages, setFailedImages] = useState({});
  const [busyId, setBusyId] = useState(null);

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

  const handleTransition = async (defect, nextStatus) => {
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

  return html`
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
          ${[
            { id: 'all', label: 'Все заявки' },
            { id: 'open', label: 'Новые' },
            { id: 'in_progress', label: 'В работе' },
            { id: 'resolved', label: 'Устранены' },
          ].map(
            (tab) => html`
              <button
                key=${tab.id}
                type="button"
                onClick=${() => setStatusFilter(tab.id)}
                className=${`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                ${tab.label}
              </button>
            `,
          )}
        </div>

        <button
          type="button"
          onClick=${onOpenCreateDefect}
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
        >
          <${Plus} weight="bold" className="h-4 w-4 shrink-0" />
          <span>Оформить заявку</span>
        </button>
      </div>

      ${filtered.length === 0
        ? html`
            <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <p className="text-sm text-[#64748B]">Заявок с выбранным статусом не найдено.</p>
            </div>
          `
        : html`
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              ${filtered.map((defect) => {
                const room = roomById.get(defect.roomId);
                const inst = instById.get(defect.institutionId);
                const reporter = userById.get(defect.reporterId);
                const assignee = defect.assigneeId ? userById.get(defect.assigneeId) : undefined;
                const hasImage = Boolean(defect.photoUrl) && !failedImages[defect.id];

                return html`
                  <div
                    key=${defect.id}
                    className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] px-5 py-3 text-xs">
                        <div className="min-w-0 font-medium text-[#475569]">
                          <span>${inst?.shortName}</span>
                          <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">·</span>
                          <span className="font-mono font-bold text-[#1D4ED8]">
                            Ауд. ${room?.number}
                          </span>
                          <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">·</span>
                          <span className="font-mono text-[#64748B] tabular-nums">
                            ${formatDateTime(defect.createdAt)}
                          </span>
                        </div>

                        <span
                          className=${`shrink-0 font-mono text-[11px] font-bold uppercase ${
                            defect.priority === 'critical'
                              ? 'text-[#BE123C]'
                              : defect.priority === 'high'
                                ? 'text-[#B45309]'
                                : 'text-[#64748B]'
                          }`}
                        >
                          ${DEFECT_PRIORITY_LABELS[defect.priority]}
                        </span>
                      </div>

                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-display text-base font-bold text-[#0F172A]">
                            ${defect.category} — ${room?.name}
                          </h3>
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold">
                            ${defect.status === 'resolved'
                              ? html`
                                  <>
                                    <${CheckCircle} weight="regular" className="h-4 w-4 shrink-0 text-[#0F766E]" />
                                    <span className="text-[#0F766E]">
                                      ${DEFECT_STATUS_LABELS[defect.status]}
                                    </span>
                                  </>
                                `
                              : defect.status === 'in_progress'
                                ? html`
                                    <>
                                      <${ClockCountdown} weight="regular" className="h-4 w-4 shrink-0 text-[#B45309]" />
                                      <span className="text-[#B45309]">
                                        ${DEFECT_STATUS_LABELS[defect.status]}
                                      </span>
                                    </>
                                  `
                                : html`
                                    <>
                                      <${Wrench} weight="regular" className="h-4 w-4 shrink-0 text-[#BE123C]" />
                                      <span className="text-[#BE123C]">
                                        ${DEFECT_STATUS_LABELS[defect.status]}
                                      </span>
                                    </>
                                  `}
                          </span>
                        </div>

                        <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                          ${defect.description}
                        </p>

                        ${defect.photoUrl &&
                        html`
                          <div className="mt-4">
                            ${hasImage
                              ? html`
                                  <button
                                    type="button"
                                    onClick=${() => setLightboxUrl(defect.photoUrl)}
                                    className="group relative block w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1"
                                  >
                                    <img
                                      src=${defect.photoUrl}
                                      alt=${`Неисправность: ${defect.category}, ауд. ${room?.number}`}
                                      referrerPolicy="no-referrer"
                                      onError=${() =>
                                        setFailedImages((prev) => ({ ...prev, [defect.id]: true }))}
                                      className="aspect-[4/3] w-full rounded-lg object-cover transition-opacity group-hover:opacity-90"
                                    />
                                  </button>
                                `
                              : html`
                                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                                    <${Camera} weight="regular" className="h-7 w-7 text-[#94A3B8]" />
                                    <span className="mt-2 text-xs font-medium">
                                      ${defect.category} · ауд. ${room?.number}
                                    </span>
                                  </div>
                                `}
                          </div>
                        `}

                        <div className="mt-4 space-y-1 text-xs text-[#64748B]">
                          <div>
                            Заявитель:{' '}
                            <span className="font-semibold text-[#0F172A]">
                              ${reporter?.fullName || '—'}
                            </span>
                          </div>
                          <div>
                            Исполнитель:{' '}
                            <span className="font-semibold text-[#0F172A]">
                              ${assignee ? assignee.fullName : 'Не назначен'}
                            </span>
                          </div>
                          ${defect.resolutionNote &&
                          html`
                            <div className="pt-1 font-medium text-[#0F172A]">
                              Заключение АХЧ: ${defect.resolutionNote}
                            </div>
                          `}
                        </div>
                      </div>
                    </div>

                    ${canResolve &&
                    defect.status !== 'resolved' &&
                    html`
                      <div className="space-y-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
                        <input
                          type="text"
                          value=${notesById[defect.id] ?? defect.resolutionNote ?? ''}
                          onChange=${(e) =>
                            setNotesById((prev) => ({ ...prev, [defect.id]: e.target.value }))}
                          placeholder="Комментарий о выполненном ремонте..."
                          className="min-h-[40px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
                        />
                        <div className="flex flex-wrap justify-end gap-2">
                          ${defect.status === 'open' &&
                          html`
                            <button
                              type="button"
                              disabled=${busyId === defect.id}
                              onClick=${() => handleTransition(defect, 'in_progress')}
                              className="min-h-[38px] rounded-xl bg-[#FFFBEB] px-3.5 text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7] disabled:opacity-50"
                            >
                              Принять в работу
                            </button>
                          `}
                          <button
                            type="button"
                            disabled=${busyId === defect.id}
                            onClick=${() => handleTransition(defect, 'resolved')}
                            className="min-h-[38px] rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50"
                          >
                            Отметить устранённой
                          </button>
                        </div>
                      </div>
                    `}
                  </div>
                `;
              })}
            </div>
          `}

      ${lightboxUrl &&
      html`
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/85 p-4"
          onClick=${() => setLightboxUrl(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick=${() => setLightboxUrl(null)}
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
            aria-label="Закрыть просмотр"
          >
            <${X} weight="bold" className="h-5 w-5" />
          </button>
          <img
            src=${lightboxUrl}
            alt="Фотофиксация неисправности"
            referrerPolicy="no-referrer"
            className="max-h-[85vh] max-w-full rounded-2xl object-contain sm:max-w-4xl"
          />
        </div>
      `}
    </div>
  `;
};
