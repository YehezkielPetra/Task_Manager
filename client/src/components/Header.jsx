import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Menu,
  Moon,
  Sun,
  User,
  Settings,
  LogOut,
  ChevronDown,
  Bell,
  CheckCheck,
} from 'lucide-react';
import api from '../utils/api';
import { useLanguage } from '../utils/i18n';
import RubberSegment from './RubberSegment';

const Header = ({
  user,
  token,
  isDarkMode,
  setIsDarkMode,
  onLogout,
  activePage = 'dashboard',
  setPage,
  onOpenMobileMenu,
}) => {
  const { lang, setLang, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef();
  const notifRef = useRef();

  const pageLabel = t.nav[activePage] || t.nav.dashboard;

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.get('/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifications(res.data.items || []);
      setUnreadCount(res.data.unread_count || 0);
    } catch {
      // silent
    }
  }, [token]);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 30000);
    return () => clearInterval(timer);
  }, [fetchNotifications, activePage]);

  useEffect(() => {
    const closeMenus = (e) => {
      if (isOpen && menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', closeMenus);
    return () => document.removeEventListener('mousedown', closeMenus);
  }, [isOpen, notifOpen]);

  const handleMarkAllRead = async () => {
    try {
      await api.put(
        '/notifications/read-all',
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // silent
    }
  };

  return (
    <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between bg-[#fafafa]/90 dark:bg-[#141415]/90 backdrop-blur-sm border-b border-black/[0.08] dark:border-white/[0.08]">
      {/* Left: Mobile menu trigger + quiet breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t.nav.toggleMenu}
          className="lg:hidden w-9 h-9 rounded-[8px] flex items-center justify-center text-[#525252] dark:text-[#a1a1a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
        >
          <Menu size={18} strokeWidth={1.5} />
        </button>

        <div className="flex items-center gap-2 text-[14px] min-w-0">
          <span className="hidden sm:inline text-[#737373] dark:text-[#85858b]">
            Task.Flow
          </span>
          <span className="hidden sm:inline text-[#737373]/60 dark:text-[#85858b]/60">
            /
          </span>
          <span className="font-medium text-[#171717] dark:text-[#ededed] truncate">
            {pageLabel}
          </span>
        </div>
      </div>

      {/* Right: Language switcher, Notification Bell, Theme toggle, Account menu */}
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        {/* EN / ID Switcher */}
        <RubberSegment
          aria-label={t.nav.language}
          items={[
            { value: 'en', label: 'EN' },
            { value: 'id', label: 'ID' },
          ]}
          value={lang}
          onChange={(val) => setLang(val)}
          size="sm"
          radius={9}
          inset={3}
        />

        {/* Notification Bell */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              if (!notifOpen) fetchNotifications();
            }}
            aria-label={t.nav.notifications}
            className="relative w-8 h-8 rounded-[8px] flex items-center justify-center text-[#525252] dark:text-[#a1a1a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
          >
            <Bell size={16} strokeWidth={1.5} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#2563eb]" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[12px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:shadow-none overflow-hidden z-50">
              <div className="px-3.5 py-2.5 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#171717] dark:text-[#ededed]">
                  {t.nav.notifications}
                  {unreadCount > 0 && (
                    <span className="ml-1.5 font-mono text-[11px] text-[#2563eb] dark:text-[#3b82f6] tabular-nums">
                      ({unreadCount})
                    </span>
                  )}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-medium text-[#2563eb] dark:text-[#3b82f6] hover:underline inline-flex items-center gap-1"
                  >
                    <CheckCheck size={12} strokeWidth={1.5} />
                    <span>{t.nav.markAllRead}</span>
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {notifications.length === 0 ? (
                  <p className="py-8 px-4 text-center text-[12px] text-[#737373] dark:text-[#85858b]">
                    {t.nav.noNotifications}
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setPage(n.target_page || 'tasks');
                        setNotifOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-[#fafafa] dark:hover:bg-[#232325]/60 transition-colors duration-150 flex items-start gap-2.5 ${
                        n.is_read ? 'opacity-70' : ''
                      }`}
                    >
                      <span
                        className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                          n.is_read
                            ? 'bg-transparent'
                            : 'bg-[#2563eb] dark:bg-[#3b82f6]'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-[12px] text-[#171717] dark:text-[#ededed] leading-snug">
                          {n.message}
                        </p>
                        <p className="font-mono text-[10px] text-[#737373] dark:text-[#85858b] mt-1 tabular-nums">
                          {n.created_at
                            ? new Date(n.created_at).toLocaleDateString(
                                lang === 'id' ? 'id-ID' : 'en-US',
                                { day: 'numeric', month: 'short' }
                              )
                            : ''}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={() => setIsDarkMode(!isDarkMode)}
          aria-label={t.nav.toggleTheme}
          className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#525252] dark:text-[#a1a1a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
        >
          {isDarkMode ? (
            <Sun size={16} strokeWidth={1.5} />
          ) : (
            <Moon size={16} strokeWidth={1.5} />
          )}
        </button>

        {/* Account dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            className="h-9 pl-1.5 pr-2 rounded-[8px] flex items-center gap-2 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
          >
            {user?.photo ? (
              <img
                src={user.photo}
                className="w-7 h-7 rounded-full object-cover border border-black/[0.08] dark:border-white/[0.12]"
                alt={user?.username || 'User'}
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-[#2563eb] text-white flex items-center justify-center text-[12px] font-medium uppercase">
                {(user?.username || 'U')[0]}
              </div>
            )}
            <span className="hidden sm:inline text-[14px] font-medium text-[#171717] dark:text-[#ededed] max-w-[120px] truncate">
              {user?.username}
            </span>
            <ChevronDown
              size={14}
              strokeWidth={1.5}
              className="hidden sm:inline text-[#737373] dark:text-[#85858b]"
            />
          </button>

          {isOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[12px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:shadow-none p-1.5 z-50">
              <div className="px-2.5 py-2 border-b border-black/[0.06] dark:border-white/[0.06] mb-1">
                <p className="text-[13px] font-medium text-[#171717] dark:text-[#ededed] truncate">
                  {user?.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPage('profile');
                  setIsOpen(false);
                }}
                className="w-full h-8 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] text-[#525252] dark:text-[#a1a1a6] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150"
              >
                <User size={15} strokeWidth={1.5} />
                <span>{t.nav.editProfile}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPage('settings');
                  setIsOpen(false);
                }}
                className="w-full h-8 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] text-[#525252] dark:text-[#a1a1a6] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150"
              >
                <Settings size={15} strokeWidth={1.5} />
                <span>{t.nav.settings}</span>
              </button>
              <div className="my-1 border-t border-black/[0.06] dark:border-white/[0.06]" />
              <button
                type="button"
                onClick={onLogout}
                className="w-full h-8 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] text-[#dc2626] dark:text-[#e5484d] hover:bg-[#dc2626]/[0.06] dark:hover:bg-[#e5484d]/[0.1] transition-colors duration-150"
              >
                <LogOut size={15} strokeWidth={1.5} />
                <span>{t.nav.logout}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
