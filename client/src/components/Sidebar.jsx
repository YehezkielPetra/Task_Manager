import React, { useEffect } from 'react';
import {
  LayoutDashboard,
  Columns3,
  CalendarDays,
  History as HistoryIcon,
  Users,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';

const NavItem = ({ icon: Icon, label, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full h-9 px-3 rounded-[8px] flex items-center gap-2.5 text-[14px] transition-colors duration-150 ease-unslop focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb] ${
      active
        ? 'bg-white dark:bg-[#232325] text-[#171717] dark:text-[#ededed] font-medium border border-black/[0.08] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
        : 'text-[#525252] dark:text-[#a1a1a6] font-normal hover:bg-black/[0.04] dark:hover:bg-white/[0.04] hover:text-[#171717] dark:hover:text-[#ededed] border border-transparent'
    }`}
  >
    <span className="w-4 h-4 flex items-center justify-center shrink-0">
      <Icon
        size={16}
        strokeWidth={1.5}
        className={
          active
            ? 'text-[#2563eb] dark:text-[#3b82f6]'
            : 'text-[#737373] dark:text-[#85858b]'
        }
      />
    </span>
    <span className="truncate">{label}</span>
  </button>
);

const SidebarContent = ({ active, setPage, onCloseMobile, isMobile }) => {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col h-full w-64 bg-[#f4f4f5] dark:bg-[#0f0f10] border-r border-black/[0.08] dark:border-white/[0.08] px-4 py-4">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-8 px-2 mb-6">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-[6px] bg-[#2563eb] flex items-center justify-center text-white text-[13px] font-semibold select-none">
            T
          </div>
          <span className="text-[16px] font-semibold tracking-[-0.01em] text-[#171717] dark:text-[#ededed]">
            Task.Flow
          </span>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t.nav.closeMenu}
            className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors duration-150"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Workspace Navigation */}
      <nav aria-label="Primary" className="flex-1">
        <p className="px-3 mb-2 text-[12px] font-normal text-[#737373] dark:text-[#85858b]">
          {t.nav.workspace}
        </p>
        <div className="space-y-1">
          <NavItem
            icon={LayoutDashboard}
            label={t.nav.dashboard}
            active={active === 'dashboard'}
            onClick={() => setPage('dashboard')}
          />
          <NavItem
            icon={Columns3}
            label={t.nav.tasks}
            active={active === 'tasks'}
            onClick={() => setPage('tasks')}
          />
          <NavItem
            icon={CalendarDays}
            label={t.nav.calendar}
            active={active === 'calendar'}
            onClick={() => setPage('calendar')}
          />
          <NavItem
            icon={HistoryIcon}
            label={t.nav.history}
            active={active === 'history'}
            onClick={() => setPage('history')}
          />
          <NavItem
            icon={Users}
            label={t.nav.teams}
            active={active === 'teams'}
            onClick={() => setPage('teams')}
          />
        </div>

        <p className="px-3 mt-6 mb-2 text-[12px] font-normal text-[#737373] dark:text-[#85858b]">
          {t.nav.account}
        </p>
        <div className="space-y-1">
          <NavItem
            icon={User}
            label={t.nav.profile}
            active={active === 'profile'}
            onClick={() => setPage('profile')}
          />
          <NavItem
            icon={Settings}
            label={t.nav.settings}
            active={active === 'settings'}
            onClick={() => setPage('settings')}
          />
        </div>
      </nav>

      {/* Quiet local status footer */}
      <div className="pt-4 mt-4 border-t border-black/[0.08] dark:border-white/[0.08] px-3 flex items-center justify-between text-[12px] text-[#737373] dark:text-[#85858b]">
        <span className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] dark:bg-[#4cc38a]" />
          <span>Supabase Cloud</span>
        </span>
        <span className="font-mono tabular-nums">v2.0</span>
      </div>
    </div>
  );
};

const Sidebar = ({ active, setPage, mobileOpen, onCloseMobile }) => {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">
        <SidebarContent active={active} setPage={setPage} isMobile={false} />
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ease-unslop ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className="fixed inset-0 bg-black/40"
          onClick={onCloseMobile}
        />
        <div
          className={`fixed inset-y-0 left-0 z-10 transition-transform duration-200 ease-unslop ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <SidebarContent
            active={active}
            setPage={setPage}
            onCloseMobile={onCloseMobile}
            isMobile
          />
        </div>
      </div>
    </>
  );
};

export default Sidebar;
