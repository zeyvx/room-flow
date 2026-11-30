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
        <div className="rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] px-5 py-4">
          <div className="text-xs font-medium text-[#5C626B]">Операций с ключами</div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#1C2026] tabular-nums">
            {summary.keyOps}
          </div>
        </div>
        <div className="rounded-lg border border-[#D5D0C7] border-l-4 border-l-[#9A6B21] bg-[#F7F6F2] px-5 py-4">
          <div className="text-xs font-medium text-[#9A6B21]">Ключей на руках</div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#1C2026] tabular-nums">
            {summary.activeKeys}
          </div>
        </div>
        <div className="rounded-lg border border-[#D5D0C7] border-l-4 border-l-[#A82828] bg-[#F7F6F2] px-5 py-4">
          <div className="text-xs font-medium text-[#A82828]">Случаев просрочки</div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#A82828] tabular-nums">
            {summary.overdueEvents}
          </div>
        </div>
        <div className="rounded-lg border border-[#D5D0C7] border-l-4 border-l-[#1E6B4B] bg-[#F7F6F2] px-5 py-4">
          <div className="text-xs font-medium text-[#1E6B4B]">Устранено заявок АХЧ</div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#1E6B4B] tabular-nums">
            {summary.resolvedDefects}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-[#D5D0C7] bg-[#F7F6F2] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | AuditActionType)}
            className="min-h-[34px] rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 px-3 py-1.5 text-xs font-medium text-[#1C2026] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
          >
            <option value="all">Все события журнала</option>
            {(Object.keys(AUDIT_ACTION_LABELS) as AuditActionType[]).map((key) => (
              <option key={key} value={key}>
                {AUDIT_ACTION_LABELS[key]}
              </option>
            ))}
          </select>

          <div className="relative w-64">
            <MagnifyingGlass
              weight="regular"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B857A]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по журналу..."
              className="min-h-[34px] w-full rounded-md border border-[#D5D0C7] bg-[#EAE7E1]/60 pr-3 pl-9 text-xs text-[#1C2026] placeholder:text-[#8B857A] focus:border-[#1F487E] focus:bg-[#F7F6F2] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="flex min-h-[34px] items-center gap-2 rounded-md bg-[#1E6B4B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#18573D] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <DownloadSimple weight="regular" className="h-4 w-4" />
          {exporting ? 'Выгрузка...' : 'Экспорт отчёта (CSV)'}
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#D5D0C7] bg-[#F7F6F2]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D5D0C7] bg-[#EFECE6] text-[#5C626B]">
                <th className="px-4 py-3 font-semibold">Дата и время</th>
                <th className="px-4 py-3 font-semibold">Корпус</th>
                <th className="px-4 py-3 font-semibold">Операция</th>
                <th className="px-4 py-3 font-semibold">Инициатор</th>
                <th className="px-4 py-3 font-semibold">Содержание</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5D0C7]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#5C626B]">
                    {auditLogs.length === 0
                      ? 'Журнал операций пока пуст. События появятся после создания корпусов, аудиторий и операций с ключами.'
                      : 'По заданному фильтру записи не найдены.'}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((entry) => {
                  const actor = userById.get(entry.actorId);
                  const inst = instById.get(entry.institutionId);
                  return (
                    <tr key={entry.id} className="transition-colors hover:bg-[#EAE7E1]/50">
                      <td className="px-4 py-3 align-top font-mono text-[#5C626B] tabular-nums whitespace-nowrap">
                        {formatDateTime(entry.createdAt)}
                      </td>
                      <td className="px-4 py-3 align-top font-medium text-[#5C626B] whitespace-nowrap">
                        {inst?.shortName || (entry.institutionId === 'system' ? 'Система' : entry.institutionId)}
                      </td>
                      <td className="px-4 py-3 align-top font-semibold text-[#1F487E] whitespace-nowrap">
                        {AUDIT_ACTION_LABELS[entry.action]}
                      </td>
                      <td className="px-4 py-3 align-top font-semibold text-[#1C2026] whitespace-nowrap">
                        {actor?.fullName || entry.actorId}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-[#1C2026]">{entry.summary}</div>
                        <div className="mt-0.5 text-[11px] text-[#5C626B]">{entry.details}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
