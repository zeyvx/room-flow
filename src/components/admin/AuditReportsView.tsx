import React, { useMemo, useState } from 'react';
import { DownloadSimple, MagnifyingGlass } from '@phosphor-icons/react';
import type {
  AuditActionType,
  AuditLogEntry,
  DefectReport,
  Institution,
  KeyAsset,
  UserProfile,
} from '../../types/roomflow.ts';
import { AUDIT_ACTION_LABELS, formatDateTime } from '../../utils/formatters.ts';

interface AuditReportsViewProps {
  institutions: Institution[];
  users: UserProfile[];
  keys: KeyAsset[];
  defects: DefectReport[];
  auditLogs: AuditLogEntry[];
  onExportCsv: () => Promise<void>;
}

export const AuditReportsView: React.FC<AuditReportsViewProps> = ({
  institutions,
  users,
  keys,
  defects,
  auditLogs,
  onExportCsv,
}) => {
  const [actionFilter, setActionFilter] = useState<'all' | AuditActionType>('all');
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);

  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const instById = useMemo(() => new Map(institutions.map((i) => [i.id, i])), [institutions]);

  const summary = useMemo(() => {
    const keyOps = auditLogs.filter(
      (a) => a.action === 'key_issue' || a.action === 'key_transfer' || a.action === 'key_return',
    ).length;
    const overdueEvents = auditLogs.filter((a) => a.action === 'key_overdue').length;
    const activeKeys = keys.filter((k) => k.status !== 'available').length;
    const resolvedDefects = defects.filter((d) => d.status === 'resolved').length;
    return { keyOps, overdueEvents, activeKeys, resolvedDefects };
  }, [auditLogs, keys, defects]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (q) {
        const actor = userById.get(entry.actorId);
        const hay = [entry.summary, entry.details, actor?.fullName || ''].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, actionFilter, search, userById]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await onExportCsv();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-xs font-medium text-[#64748B]">Операций с ключами</div>
          <div className="mt-1.5 font-display text-2xl font-extrabold text-[#0F172A] tabular-nums">
            {summary.keyOps}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-xs font-medium text-[#B45309]">Ключей на руках</div>
          <div className="mt-1.5 font-display text-2xl font-extrabold text-[#0F172A] tabular-nums">
            {summary.activeKeys}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-xs font-medium text-[#BE123C]">Случаев просрочки</div>
          <div className="mt-1.5 font-display text-2xl font-extrabold text-[#BE123C] tabular-nums">
            {summary.overdueEvents}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-xs font-medium text-[#0F766E]">Устранено заявок АХЧ</div>
          <div className="mt-1.5 font-display text-2xl font-extrabold text-[#0F766E] tabular-nums">
            {summary.resolvedDefects}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | AuditActionType)}
            className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          >
            <option value="all">Все события журнала</option>
            {(Object.keys(AUDIT_ACTION_LABELS) as AuditActionType[]).map((key) => (
              <option key={key} value={key}>
                {AUDIT_ACTION_LABELS[key]}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              weight="regular"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по журналу..."
              className="min-h-[40px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50 whitespace-nowrap"
        >
          <DownloadSimple weight="regular" className="h-4 w-4 shrink-0" />
          <span>{exporting ? 'Выгрузка...' : 'Экспорт CSV'}</span>
        </button>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-xs text-[#64748B]">
          {auditLogs.length === 0
            ? 'Журнал операций пока пуст. События появятся после создания корпусов, аудиторий и операций с ключами.'
            : 'По заданному фильтру записи не найдены.'}
        </div>
      ) : (
        <>
          {/* Mobile Audit Cards */}
          <div className="space-y-3 md:hidden">
            {filteredLogs.map((entry) => {
              const actor = userById.get(entry.actorId);
              const inst = instById.get(entry.institutionId);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#1D4ED8]">
                      {AUDIT_ACTION_LABELS[entry.action]}
                    </span>
                    <span className="shrink-0 font-mono text-[#64748B] tabular-nums">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1.5 font-display text-sm font-bold text-[#0F172A]">
                    {entry.summary}
                  </div>
                  <div className="mt-1 text-xs text-[#475569]">{entry.details}</div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-[11px] text-[#64748B]">
                    <span className="truncate font-semibold text-[#0F172A]">
                      {actor?.fullName || entry.actorId}
                    </span>
                    <span className="shrink-0">
                      {inst?.shortName || (entry.institutionId === 'system' ? 'Система' : entry.institutionId)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                    <th className="px-4 py-3.5 font-semibold">Дата и время</th>
                    <th className="px-4 py-3.5 font-semibold">Корпус</th>
                    <th className="px-4 py-3.5 font-semibold">Операция</th>
                    <th className="px-4 py-3.5 font-semibold">Инициатор</th>
                    <th className="px-4 py-3.5 font-semibold">Содержание</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredLogs.map((entry) => {
                    const actor = userById.get(entry.actorId);
                    const inst = instById.get(entry.institutionId);
                    return (
                      <tr key={entry.id} className="transition-colors hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3.5 align-top font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatDateTime(entry.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 align-top font-medium text-[#64748B] whitespace-nowrap">
                          {inst?.shortName || (entry.institutionId === 'system' ? 'Система' : entry.institutionId)}
                        </td>
                        <td className="px-4 py-3.5 align-top font-semibold text-[#1D4ED8] whitespace-nowrap">
                          {AUDIT_ACTION_LABELS[entry.action]}
                        </td>
                        <td className="px-4 py-3.5 align-top font-semibold text-[#0F172A] whitespace-nowrap">
                          {actor?.fullName || entry.actorId}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-[#0F172A]">{entry.summary}</div>
                          <div className="mt-0.5 text-[11px] text-[#64748B]">{entry.details}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
