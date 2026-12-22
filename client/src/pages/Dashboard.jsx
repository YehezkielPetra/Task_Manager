import React, { useState, useEffect } from 'react';
import { ArrowRight, Calendar } from 'lucide-react';
import api from '../utils/api';
import { useLanguage } from '../utils/i18n';

const StatCard = ({ label, count, dotColor, subtext }) => (
  <div className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[12px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
    <div className="flex items-center gap-2 mb-3">
      {dotColor && <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />}
      <span className="text-[13px] text-[#525252] dark:text-[#a1a1a6]">
        {label}
      </span>
    </div>
    <p className="text-[32px] font-medium leading-none tracking-[-0.02em] text-[#171717] dark:text-[#ededed] tabular-nums">
      {count}
    </p>
    {subtext && (
      <p className="text-[12px] text-[#737373] dark:text-[#85858b] mt-2 font-mono tabular-nums">
        {subtext}
      </p>
    )}
  </div>
);

const WorkspaceBarRow = ({ label, stats, t }) => {
  const total = stats.todo + stats.inProgress + stats.done;
  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);

  const todayIso = new Date().toISOString().slice(0, 10);

  const dueBadge = (due) => {
    if (due < todayIso) {
      return {
        label: `${t.dashboard.overdue} · ${due}`,
        cls: 'text-[#dc2626] dark:text-[#e5484d]',
      };
    }
    if (due === todayIso) {
      return {
        label: t.dashboard.dueToday,
        cls: 'text-[#d97706] dark:text-[#f59e0b]',
      };
    }
    return {
      label: due,
      cls: 'text-[#737373] dark:text-[#85858b]',
    };
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-medium text-[#171717] dark:text-[#ededed]">
          {label}
        </span>
        <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
          {stats.done}/{total} {t.dashboard.tasksUnit} ({pct(stats.done)}%)
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-[#f4f4f5] dark:bg-[#232325] overflow-hidden flex">
        {total > 0 && (
          <>
            <div
              style={{ width: `${(stats.done / total) * 100}%` }}
              className="bg-[#16a34a] dark:bg-[#4cc38a] h-full"
            />
            <div
              style={{ width: `${(stats.inProgress / total) * 100}%` }}
              className="bg-[#d97706] dark:bg-[#f59e0b] h-full"
            />
            <div
              style={{ width: `${(stats.todo / total) * 100}%` }}
              className="bg-[#a1a1aa] dark:bg-[#52525b] h-full"
            />
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#737373] dark:text-[#85858b] font-mono tabular-nums">
        <span>
          {t.dashboard.todo}: {stats.todo}
        </span>
        <span>
          {t.dashboard.inProgress}: {stats.inProgress}
        </span>
        <span>
          {t.dashboard.done}: {stats.done}
        </span>
      </div>
    </div>
  );
};

const Dashboard = ({ token, setPage }) => {
  const { t } = useLanguage();
  const [personalStats, setPersonalStats] = useState({
    todo: 0,
    inProgress: 0,
    done: 0,
  });
  const [teamStats, setTeamStats] = useState({
    todo: 0,
    inProgress: 0,
    done: 0,
  });
  const [recentTasks, setRecentTasks] = useState([]);
  const [upcomingTasks, setUpcomingTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAllStats = async () => {
      try {
        setLoading(true);
        const authToken = token || localStorage.getItem('token');
        const headers = { Authorization: `Bearer ${authToken}` };

        const [resPersonal, resTeam] = await Promise.all([
          api.get('/tasks/personal', { headers }),
          api.get('/tasks/team', { headers }),
        ]);

        const calc = (data) => ({
          todo: data.filter((x) => x.status.toLowerCase().trim() === 'todo').length,
          inProgress: data.filter(
            (x) => x.status.toLowerCase().trim() === 'in progress'
          ).length,
          done: data.filter((x) => x.status.toLowerCase().trim() === 'done').length,
        });

        setPersonalStats(calc(resPersonal.data));
        setTeamStats(calc(resTeam.data));

        const combined = [...resPersonal.data, ...resTeam.data].sort(
          (a, b) => new Date(b.created_at) - new Date(a.created_at)
        );
        setRecentTasks(combined.slice(0, 5));

        const scheduled = combined
          .filter(
            (x) => x.due_date && (x.status || '').toLowerCase().trim() !== 'done'
          )
          .sort((a, b) => a.due_date.localeCompare(b.due_date));
        setUpcomingTasks(scheduled.slice(0, 5));
      } catch (err) {
        console.error('Failed to load overview stats:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAllStats();
  }, [token]);

  const totalTodo = personalStats.todo + teamStats.todo;
  const totalInProgress = personalStats.inProgress + teamStats.inProgress;
  const totalDone = personalStats.done + teamStats.done;
  const totalAll = totalTodo + totalInProgress + totalDone;
  const completionPct = totalAll > 0 ? Math.round((totalDone / totalAll) * 100) : 0;

  const statusDot = (status) => {
    const s = (status || '').toLowerCase().trim();
    if (s === 'done') return 'bg-[#16a34a] dark:bg-[#4cc38a]';
    if (s === 'in progress') return 'bg-[#d97706] dark:bg-[#f59e0b]';
    return 'bg-[#a1a1aa] dark:bg-[#71717a]';
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const dueBadge = (due) => {
    if (due < todayIso) {
      return {
        label: `${t.dashboard.overdue} · ${due}`,
        cls: 'text-[#dc2626] dark:text-[#e5484d]',
      };
    }
    if (due === todayIso) {
      return {
        label: t.dashboard.dueToday,
        cls: 'text-[#d97706] dark:text-[#f59e0b]',
      };
    }
    return {
      label: due,
      cls: 'text-[#737373] dark:text-[#85858b]',
    };
  };

  return (
    <div className="space-y-6 page-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#171717] dark:text-[#ededed]">
            {t.dashboard.title}
          </h1>
          <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1">
            {t.dashboard.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage('tasks')}
            className="h-9 px-4 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors duration-150 active:scale-[0.98]"
          >
            <span>{t.dashboard.openBoard}</span>
            <ArrowRight size={14} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => setPage('teams')}
            className="h-9 px-4 rounded-[8px] bg-white dark:bg-[#19191b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] text-[#171717] dark:text-[#ededed] border border-black/[0.08] dark:border-white/[0.08] text-[13px] font-medium transition-colors duration-150"
          >
            {t.dashboard.manageTeam}
          </button>
        </div>
      </div>

      {/* Top Row: 4 Compact Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={t.dashboard.totalTasks}
          count={loading ? '—' : totalAll}
          subtext={`${completionPct}% ${t.dashboard.completionRate.toLowerCase()}`}
        />
        <StatCard
          label={t.dashboard.todo}
          count={loading ? '—' : totalTodo}
          dotColor="bg-[#a1a1aa] dark:bg-[#71717a]"
          subtext={`${t.board.filterPersonal}: ${personalStats.todo} · ${t.board.filterTeam}: ${teamStats.todo}`}
        />
        <StatCard
          label={t.dashboard.inProgress}
          count={loading ? '—' : totalInProgress}
          dotColor="bg-[#d97706] dark:bg-[#f59e0b]"
          subtext={`${t.board.filterPersonal}: ${personalStats.inProgress} · ${t.board.filterTeam}: ${teamStats.inProgress}`}
        />
        <StatCard
          label={t.dashboard.done}
          count={loading ? '—' : totalDone}
          dotColor="bg-[#16a34a] dark:bg-[#4cc38a]"
          subtext={`${t.board.filterPersonal}: ${personalStats.done} · ${t.board.filterTeam}: ${teamStats.done}`}
        />
      </div>

      {/* Asymmetric Split: 2/3 Distribution Moment + 1/3 Recent Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Moment: Task Distribution */}
        <section className="lg:col-span-2 bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-medium text-[#171717] dark:text-[#ededed]">
                {t.dashboard.distributionTitle}
              </h2>
              <p className="text-[13px] text-[#737373] dark:text-[#85858b] mt-0.5">
                {t.dashboard.distributionSubtitle}
              </p>
            </div>
            <div className="flex items-center gap-4 text-[12px] text-[#525252] dark:text-[#a1a1a6]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#16a34a] dark:bg-[#4cc38a]" />
                {t.dashboard.done}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#d97706] dark:bg-[#f59e0b]" />
                {t.dashboard.inProgress}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#a1a1aa] dark:bg-[#52525b]" />
                {t.dashboard.todo}
              </span>
            </div>
          </div>

          <div className="space-y-6 pt-2">
            <WorkspaceBarRow
              label={t.dashboard.personalSection}
              stats={personalStats}
              t={t}
            />
            <div className="border-t border-black/[0.06] dark:border-white/[0.06]" />
            <WorkspaceBarRow
              label={t.dashboard.teamSection}
              stats={teamStats}
              t={t}
            />
          </div>
        </section>

        {/* Secondary Column: Upcoming & Overdue + Recent Tasks */}
        <section className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[16px] font-medium text-[#171717] dark:text-[#ededed] inline-flex items-center gap-2">
              <Calendar
                size={15}
                strokeWidth={1.5}
                className="text-[#737373] dark:text-[#85858b]"
              />
              <span>{t.dashboard.upcomingTitle}</span>
            </h2>
            <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
              {upcomingTasks.length}
            </span>
          </div>

          {upcomingTasks.length === 0 ? (
            <div className="py-6 text-center text-[13px] text-[#737373] dark:text-[#85858b]">
              {t.dashboard.noUpcoming}
            </div>
          ) : (
            <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.06] mb-5">
              {upcomingTasks.map((task) => {
                const badge = dueBadge(task.due_date);
                return (
                  <li
                    key={task.id}
                    className="py-2.5 first:pt-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(
                          task.status
                        )}`}
                      />
                      <span className="text-[13px] text-[#171717] dark:text-[#ededed] truncate">
                        {task.title}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[11px] shrink-0 tabular-nums ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                {t.board.title}
              </h3>
              <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
                {recentTasks.length}
              </span>
            </div>

            {recentTasks.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-6 text-[13px] text-[#737373] dark:text-[#85858b]">
                {t.dashboard.noTasksYet}
              </div>
            ) : (
              <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {recentTasks.map((task) => (
                  <li
                    key={task.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(
                          task.status
                        )}`}
                      />
                      <span className="text-[13px] text-[#171717] dark:text-[#ededed] truncate">
                        {task.title}
                      </span>
                    </div>
                    <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] shrink-0 tabular-nums">
                      TSK-{task.id}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
