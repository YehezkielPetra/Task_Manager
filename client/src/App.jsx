import React, { useState, useEffect } from 'react';
import { supabase } from './utils/supabase';

import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ScribbleTransition from './components/ScribbleTransition';

import KanbanBoard from './pages/KanbanBoard';
import Calendar from './pages/Calendar';
import Dashboard from './pages/Dashboard';
import Teams from './pages/Teams';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import History from './pages/History';
import Auth from './pages/Auth';

function App() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  const [token, setToken] = useState(localStorage.getItem('token'));
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scribbleActive, setScribbleActive] = useState(false);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    setCurrentPage('dashboard');
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    // Sync Supabase Auth session on boot and on token refresh/sign-out
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.access_token) {
        setToken(session.access_token);
        localStorage.setItem('token', session.access_token);
      } else {
        setToken(null);
        setUser(null);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setToken(null);
        setUser(null);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      } else if (session?.access_token) {
        setToken(session.access_token);
        localStorage.setItem('token', session.access_token);
      }
    });

    const onUnauthorized = () => {
      setToken(null);
      setUser(null);
      setCurrentPage('dashboard');
      setMobileMenuOpen(false);
    };
    window.addEventListener('taskflow:unauthorized', onUnauthorized);
    return () => {
      subscription.unsubscribe();
      window.removeEventListener('taskflow:unauthorized', onUnauthorized);
    };
  }, []);

  const handleSelectPage = (page) => {
    setCurrentPage(page);
    setMobileMenuOpen(false);
  };

  const handleSignInTransition = (newToken, newUser) => {
    setScribbleActive(true);
    // Swap to main page at the peak of the blue scribble cover (~440ms)
    setTimeout(() => {
      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(newUser));
      setToken(newToken);
      setUser(newUser);
      setCurrentPage('dashboard');
    }, 440);
    // Remove overlay after scribble sweeps off-screen
    setTimeout(() => {
      setScribbleActive(false);
    }, 960);
  };

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#141415] text-[#171717] dark:text-[#ededed] transition-colors duration-200 ease-unslop">
      <ScribbleTransition active={scribbleActive} />

      {!token ? (
        <Auth
          isDarkMode={isDarkMode}
          setIsDarkMode={setIsDarkMode}
          onSignInSuccess={handleSignInTransition}
        />
      ) : (
        <div className="flex min-h-screen">
          {/* DESKTOP SIDEBAR + MOBILE DRAWER */}
          <Sidebar
            active={currentPage}
            setPage={handleSelectPage}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />

          {/* MAIN COLUMN */}
          <div className="flex-1 flex flex-col min-w-0">
            <Header
              user={user}
              token={token}
              isDarkMode={isDarkMode}
              setIsDarkMode={setIsDarkMode}
              onLogout={handleLogout}
              activePage={currentPage}
              setPage={handleSelectPage}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />

            <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
              <div className="max-w-[1440px] mx-auto">
                {currentPage === 'dashboard' && (
                  <Dashboard user={user} token={token} setPage={handleSelectPage} />
                )}
                {currentPage === 'tasks' && <KanbanBoard token={token} user={user} />}
                {currentPage === 'calendar' && <Calendar token={token} user={user} />}
                {currentPage === 'teams' && <Teams token={token} />}
                {currentPage === 'history' && <History token={token} />}
                {currentPage === 'profile' && (
                  <Profile user={user} setUser={setUser} token={token} />
                )}
                {currentPage === 'settings' && (
                  <Settings
                    token={token}
                    onLogout={handleLogout}
                    isDarkMode={isDarkMode}
                    setIsDarkMode={setIsDarkMode}
                  />
                )}
              </div>
            </main>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
