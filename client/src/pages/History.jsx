import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, CheckCircle2, Download } from 'lucide-react';
import api from '../utils/api';
import { useLanguage } from '../utils/i18n';
import RubberSegment from '../components/RubberSegment';

const escapeCsv = (val) => {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

const History = ({ token }) => {
  const { lang, t } = useLanguage();
  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all');
  const searchInputRef = useRef(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await api.get('/tasks', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const completed = res.data.filter(
          (item) => item.status.toLowerCase().trim() === 'done'
        );
        setHistory(completed);
      } catch (err) {
        console.error('Failed to load history:', err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchHistory();
  }, [token]);

  // '/' keyboard shortcut focuses search
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((task) => {
      if (scopeFilter === 'personal' && task.team_id !== null) return false;
      if (scopeFilter === 'team' && task.team_id === null) return false;
      if (!q) return true;
      return (
        (task.title || '').toLowerCase().includes(q) ||
        (task.description || '').toLowerCase().includes(q) ||
        `tsk-${task.id}`.includes(q)
      );
    });
  }, [history, searchQuery, scopeFilter]);

  const formatDate = (iso) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const priorityLabel = (p) => {
    if (p === 'high') return t.board.priorityHigh;
    if (p === 'low') return t.board.priorityLow;
    return t.board.priorityMedium;
  };

  const handleExportCsv = () => {
    const header = [
      'Key',
      'Title',
      'Description',
      'Priority',
      'Scope',
      'Team',
      'Assignee',
      'Due Date',
      'Created At',
      'Status',
    ];
    const rows = filtered.map((task) => [
      `TSK-${task.id}`,
      task.title,
      task.description || '',
      task.priority || 'medium',
      task.team_id ? 'Team' : 'Personal',
      task.team_name || '',
      task.assignee_name || '',
      task.due_date || '',
      task.created_at || '',
      task.status,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsv).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskflow-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 page-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#171717] dark:text-[#ededed]">
            {t.history.title}
          </h1>
          <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1">
            {t.history.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="h-9 px-3.5 rounded-[8px] bg-white dark:bg-[#19191b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] disabled:opacity-40 disabled:cursor-not-allowed text-[#171717] dark:text-[#ededed] border border-black/[0.08] dark:border-white/[0.08] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 shrink-0"
        >
          <Download size={15} strokeWidth={1.5} />
          <span>{t.history.exportCsv}</span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            size={15}
            strokeWidth={1.5}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737373] dark:text-[#85858b] pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.history.searchPlaceholder}
            className="w-full h-9 pl-9 pr-9 rounded-[8px] bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] text-[13px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
          />
          <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono rounded-[4px] bg-[#f4f4f5] dark:bg-[#232325] text-[#737373] dark:text-[#85858b] border border-black/[0.06] dark:border-white/[0.06] pointer-events-none">
            /
          </kbd>
        </div>

        <div className="self-start sm:self-auto">
          <RubberSegment
            aria-label={t.board.filterAria}
            items={[
              { value: 'all', label: t.board.filterAll },
              { value: 'personal', label: t.board.filterPersonal },
              { value: 'team', label: t.board.filterTeam },
            ]}
            value={scopeFilter}
            onChange={(val) => setScopeFilter(val)}
            size="sm"
            radius={9}
            inset={3}
            equalSlots={false}
          />
        </div>
      </div>

      {/* Container */}
      <div className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
        {isLoading ? (
          <div className="py-16 text-center text-[13px] text-[#737373] dark:text-[#85858b]">
            {t.common.loading}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-4 text-center flex flex-col items-center gap-2">
            <CheckCircle2
              size={24}
              strokeWidth={1.5}
              className="text-[#737373] dark:text-[#85858b]"
            />
            <p className="text-[14px] font-medium text-[#171717] dark:text-[#ededed]">
              {t.history.emptyTitle}
            </p>
            <p className="text-[13px] text-[#737373] dark:text-[#85858b]">
              {t.history.emptySubtitle}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <ul className="sm:hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {filtered.map((task) => (
                <li key={task.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] dark:bg-[#4cc38a]" />
                      TSK-{task.id}
                    </span>
                    <span className="text-[12px] text-[#737373] dark:text-[#85858b] font-mono tabular-nums">
                      {formatDate(task.created_at)}
                    </span>
                  </div>
                  <p className="text-[14px] font-medium text-[#171717] dark:text-[#ededed]">
                    {task.title}
                  </p>
                  <p className="text-[13px] text-[#525252] dark:text-[#a1a1a6] line-clamp-2">
                    {task.description || t.board.noDescription}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6]">
                        {task.team_id
                          ? task.team_name || t.board.teamBadge
                          : t.board.personalBadge}
                      </span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6]">
                        {priorityLabel(task.priority)}
                      </span>
                    </div>
                    <span className="text-[12px] font-medium text-[#16a34a] dark:text-[#4cc38a]">
                      {t.history.finished}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#141415] text-[12px] font-medium text-[#737373] dark:text-[#85858b]">
                    <th className="py-3 px-4 w-28">{t.history.colKey}</th>
                    <th className="py-3 px-4">{t.history.colTask}</th>
                    <th className="py-3 px-4 w-24">{t.history.colPriority}</th>
                    <th className="py-3 px-4 w-28">{t.history.colScope}</th>
                    <th className="py-3 px-4 w-32">{t.history.colDate}</th>
                    <th className="py-3 px-4 w-24 text-right">
                      {t.history.colStatus}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {filtered.map((task) => (
                    <tr
                      key={task.id}
                      className="hover:bg-[#fafafa] dark:hover:bg-[#232325]/50 transition-colors duration-150"
                    >
                      <td className="py-3.5 px-4 font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] dark:bg-[#4cc38a]" />
                          TSK-{task.id}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-[14px] font-medium text-[#171717] dark:text-[#ededed]">
                          {task.title}
                        </p>
                        <p className="text-[12px] text-[#737373] dark:text-[#85858b] truncate max-w-md mt-0.5">
                          {task.description || t.board.noDescription}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-[12px] text-[#525252] dark:text-[#a1a1a6]">
                        {priorityLabel(task.priority)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-[12px] px-2 py-0.5 rounded-[4px] bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6]">
                          {task.team_id
                            ? task.team_name || t.board.teamBadge
                            : t.board.personalBadge}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums whitespace-nowrap">
                        {formatDate(task.created_at)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="text-[12px] font-medium text-[#16a34a] dark:text-[#4cc38a]">
                          {t.history.finished}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default History;
