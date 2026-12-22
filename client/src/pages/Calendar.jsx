import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import api, { decodeJwt } from '../utils/api';
import { useLanguage } from '../utils/i18n';
import TaskDetailDrawer from '../components/TaskDetailDrawer';

const Calendar = ({ token, user }) => {
  const { lang, t } = useLanguage();
  const [tasks, setTasks] = useState([]);
  const [viewDate, setViewDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const currentUserId = useMemo(() => {
    if (user?.id) return user.id;
    return decodeJwt(token)?.id ?? null;
  }, [token, user]);

  const fetchTasks = useCallback(async () => {
    try {
      const res = await api.get('/tasks', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setTasks(res.data || []);
    } catch (err) {
      console.error('Failed to fetch calendar tasks:', err);
    }
  }, [token]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const todayIso = new Date().toISOString().slice(0, 10);

  const monthLabel = viewDate.toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    { month: 'long', year: 'numeric' }
  );

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstDay; i += 1) {
      cells.push({ dateIso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateIso: `${year}-${mm}-${dd}`, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateIso: null, dayNum: null });
    }
    return cells;
  }, [year, month]);

  const tasksByDate = useMemo(() => {
    const map = {};
    tasks.forEach((task) => {
      if (!task.due_date) return;
      if (!map[task.due_date]) map[task.due_date] = [];
      map[task.due_date].push(task);
    });
    return map;
  }, [tasks]);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const scheduledThisMonth = useMemo(
    () =>
      tasks
        .filter((x) => x.due_date && x.due_date.startsWith(monthPrefix))
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [tasks, monthPrefix]
  );

  const unscheduledTasks = useMemo(
    () =>
      tasks.filter(
        (x) => !x.due_date && (x.status || '').toLowerCase().trim() !== 'done'
      ),
    [tasks]
  );

  const selectedTask = useMemo(
    () => tasks.find((x) => x.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const statusDot = (status) => {
    const s = (status || '').toLowerCase().trim();
    if (s === 'done') return 'bg-[#16a34a] dark:bg-[#4cc38a]';
    if (s === 'in progress') return 'bg-[#d97706] dark:bg-[#f59e0b]';
    return 'bg-[#a1a1aa] dark:bg-[#71717a]';
  };

  return (
    <div className="space-y-6 page-enter">
      {/* Header & Month Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#171717] dark:text-[#ededed]">
            {t.calendar.title}
          </h1>
          <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1">
            {t.calendar.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewDate(new Date(year, month - 1, 1))}
            aria-label={t.calendar.prevMonth}
            className="w-9 h-9 rounded-[8px] bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#525252] dark:text-[#a1a1a6] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] transition-colors duration-150"
          >
            <ChevronLeft size={16} strokeWidth={1.5} />
          </button>
          <span className="min-w-[140px] text-center text-[14px] font-medium text-[#171717] dark:text-[#ededed] capitalize">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => setViewDate(new Date(year, month + 1, 1))}
            aria-label={t.calendar.nextMonth}
            className="w-9 h-9 rounded-[8px] bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#525252] dark:text-[#a1a1a6] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] transition-colors duration-150"
          >
            <ChevronRight size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
            className="h-9 px-3 rounded-[8px] bg-[#f4f4f5] dark:bg-[#232325] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-[13px] font-medium text-[#171717] dark:text-[#ededed] transition-colors duration-150"
          >
            {t.calendar.today}
          </button>
        </div>
      </div>

      {/* Desktop / Tablet 7-Column Calendar Grid */}
      <div className="hidden sm:block bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
        <div className="grid grid-cols-7 border-b border-black/[0.08] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#141415]">
          {t.calendar.days.map((day) => (
            <div
              key={day}
              className="py-2.5 px-3 text-[12px] font-medium text-[#737373] dark:text-[#85858b]"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          {calendarCells.map((cell, idx) => {
            const cellTasks = cell.dateIso ? tasksByDate[cell.dateIso] || [] : [];
            const isToday = cell.dateIso === todayIso;

            return (
              <div
                key={idx}
                className={`min-h-[110px] p-2 flex flex-col gap-1.5 ${
                  cell.dateIso
                    ? 'bg-white dark:bg-[#19191b]'
                    : 'bg-[#fafafa]/60 dark:bg-[#141415]/60'
                }`}
              >
                {cell.dayNum && (
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[12px] tabular-nums ${
                      isToday
                        ? 'bg-[#2563eb] text-white font-medium'
                        : 'text-[#525252] dark:text-[#a1a1a6]'
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                )}

                <div className="space-y-1">
                  {cellTasks.map((task) => {
                    const isOverdue =
                      task.due_date < todayIso &&
                      (task.status || '').toLowerCase().trim() !== 'done';
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className={`w-full text-left px-2 py-1 rounded-[6px] text-[11px] flex items-center gap-1.5 truncate transition-colors duration-150 border ${
                          isOverdue
                            ? 'bg-[#dc2626]/[0.08] border-[#dc2626]/20 text-[#dc2626] dark:text-[#e5484d]'
                            : 'bg-[#f4f4f5] dark:bg-[#232325] border-black/[0.05] dark:border-white/[0.06] text-[#171717] dark:text-[#ededed] hover:border-[#2563eb]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(
                            task.status
                          )}`}
                        />
                        <span className="truncate">{task.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile Agenda View (< sm) */}
      <div className="sm:hidden bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-4">
        {scheduledThisMonth.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[#737373] dark:text-[#85858b] flex flex-col items-center gap-2">
            <CalendarIcon size={20} strokeWidth={1.5} />
            <span>{t.calendar.noScheduled}</span>
          </div>
        ) : (
          <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {scheduledThisMonth.map((task) => (
              <li key={task.id} className="py-3 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(task.id)}
                  className="w-full text-left flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(
                        task.status
                      )}`}
                    />
                    <span className="text-[14px] font-medium text-[#171717] dark:text-[#ededed] truncate">
                      {task.title}
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums shrink-0">
                    {task.due_date}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Unscheduled Active Tasks */}
      {unscheduledTasks.length > 0 && (
        <section className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-medium text-[#171717] dark:text-[#ededed]">
              {t.calendar.unscheduled}
            </h2>
            <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
              {unscheduledTasks.length}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unscheduledTasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => setSelectedTaskId(task.id)}
                className="h-8 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.08] dark:border-white/[0.08] hover:border-[#2563eb] text-[12px] text-[#171717] dark:text-[#ededed] inline-flex items-center gap-2 transition-colors duration-150"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusDot(task.status)}`} />
                <span className="font-mono text-[#737373] dark:text-[#85858b]">
                  TSK-{task.id}
                </span>
                <span>{task.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <TaskDetailDrawer
        task={selectedTask}
        token={token}
        currentUserId={currentUserId}
        onClose={() => setSelectedTaskId(null)}
        onMutate={fetchTasks}
      />
    </div>
  );
};

export default Calendar;
