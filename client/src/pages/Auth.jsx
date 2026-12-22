import React, { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { Moon, Sun, Eye, EyeOff, Mail } from 'lucide-react';
import api from '../utils/api';
import { useLanguage } from '../utils/i18n';
import RubberSegment from '../components/RubberSegment';
import GradientASCII from '../components/GradientASCII';

const FloatingField = ({
  id,
  label,
  type = 'text',
  value,
  onChange,
  required,
  showLabel,
  hideLabel,
}) => {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const actualType = isPassword ? (visible ? 'text' : 'password') : type;

  return (
    <div className="relative">
      <input
        id={id}
        type={actualType}
        placeholder=" "
        required={required}
        value={value}
        onChange={onChange}
        className={`peer w-full h-[52px] pt-4 pb-1.5 pl-3.5 ${
          isPassword ? 'pr-10' : 'pr-3.5'
        } rounded-[10px] bg-white/70 dark:bg-[#141415]/55 backdrop-blur-md border border-black/[0.12] dark:border-white/[0.14] text-[14px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb] dark:focus:border-[#60a5fa] focus:ring-2 focus:ring-[#2563eb]/25 transition-colors duration-150`}
      />
      <label
        htmlFor={id}
        className="pointer-events-none absolute left-3.5 top-2 translate-y-0 text-[11px] font-medium bg-transparent text-[#525252] dark:text-[#a1a1a6] transition-[top,transform,font-size,color] duration-150 ease-unslop peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-[14px] peer-placeholder-shown:font-normal peer-placeholder-shown:text-[#737373] dark:peer-placeholder-shown:text-[#a1a1a6] peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:font-medium peer-focus:text-[#2563eb] dark:peer-focus:text-[#60a5fa]"
      >
        {label}
      </label>
      {isPassword && (
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? hideLabel : showLabel}
          title={visible ? hideLabel : showLabel}
          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] flex items-center justify-center text-[#737373] dark:text-[#a1a1a6] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150"
        >
          {visible ? (
            <EyeOff size={16} strokeWidth={1.5} />
          ) : (
            <Eye size={16} strokeWidth={1.5} />
          )}
        </button>
      )}
    </div>
  );
};

const Auth = ({ onSignInSuccess, isDarkMode, setIsDarkMode }) => {
  const { lang, setLang, t } = useLanguage();
  const [isLogin, setIsLogin] = useState(true);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    rePassword: '',
  });

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleResendConfirmation = async () => {
    if (!pendingConfirmEmail || resendCooldown > 0 || resending) return;
    try {
      setResending(true);
      await api.post('/resend-confirmation', { email: pendingConfirmEmail });
      setResendCooldown(60);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: t.auth.resendSentToast,
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: t.auth.errorTitle,
        text: err.response?.data?.message || t.auth.connectionError,
        confirmButtonColor: '#dc2626',
      });
    } finally {
      setResending(false);
    }
  };

  const validateEmail = (email) =>
    String(email)
      .toLowerCase()
      .match(
        /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
      );

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isLogin) {
      if (!validateEmail(formData.email)) {
        return Swal.fire({
          icon: 'error',
          title: t.auth.invalidEmailTitle,
          text: t.auth.invalidEmailText,
          confirmButtonColor: '#2563eb',
        });
      }
      if (formData.password !== formData.rePassword) {
        return Swal.fire({
          icon: 'warning',
          title: t.auth.passwordMismatchTitle,
          text: t.auth.passwordMismatchText,
          confirmButtonColor: '#2563eb',
        });
      }
    }

    const endpoint = isLogin ? '/login' : '/register';

    try {
      Swal.showLoading();
      const res = await api.post(endpoint, formData);
      Swal.close();

      if (isLogin) {
        setPendingConfirmEmail('');
        onSignInSuccess(res.data.token, res.data.user);
      } else {
        if (res.data?.needsEmailConfirm) {
          setPendingConfirmEmail(res.data.email || formData.email.trim());
        }
        Swal.fire({
          icon: 'success',
          title: t.auth.registerSuccessTitle,
          text: res.data?.needsEmailConfirm
            ? t.auth.registerConfirmEmailText
            : t.auth.registerSuccessText,
          confirmButtonColor: '#2563eb',
        });
        setIsLogin(true);
      }
    } catch (err) {
      if (
        err.response?.data?.code === 'EMAIL_NOT_CONFIRMED' &&
        err.response?.data?.email
      ) {
        setPendingConfirmEmail(err.response.data.email);
      }
      Swal.fire({
        icon: 'error',
        title: t.auth.errorTitle,
        text: err.response?.data?.message || t.auth.connectionError,
        confirmButtonColor: '#dc2626',
      });
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#fafafa] dark:bg-[#141415] text-[#171717] dark:text-[#ededed] px-4 py-6 overflow-hidden transition-colors duration-200 ease-unslop">
      {/* Interactive WebGL ASCII Background matched to Task.Flow Cobalt + Graphite palette */}
      <div className="absolute inset-0 z-0 pointer-events-none" aria-hidden="true">
        <GradientASCII
          colors={
            isDarkMode
              ? ['#1e3a8a', '#2563eb', '#3b82f6', '#93c5fd']
              : ['#1d4ed8', '#2563eb', '#60a5fa', '#dbeafe']
          }
          shape="horizon"
          characters=" =+xX0S8#@"
          cellSize={18}
          density={0.8}
          glyphOpacity={isDarkMode ? 0.85 : 0.72}
          gradientOpacity={isDarkMode ? 0.88 : 0.75}
          glow={isDarkMode ? 0.2 : 0.1}
          lightMode={!isDarkMode}
          mouseInteraction
          clickEffect="wave"
        />
      </div>

      {/* Top utility bar */}
      <div className="relative z-10 w-full max-w-[1440px] mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-[6px] bg-[#2563eb] flex items-center justify-center text-white text-[13px] font-semibold">
            T
          </div>
          <span className="text-[16px] font-semibold tracking-[-0.01em]">
            Task.Flow
          </span>
        </div>

        <div className="flex items-center gap-2">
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

          <button
            type="button"
            onClick={() => setIsDarkMode(!isDarkMode)}
            aria-label={t.nav.toggleTheme}
            className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#525252] dark:text-[#a1a1a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors duration-150"
          >
            {isDarkMode ? (
              <Sun size={16} strokeWidth={1.5} />
            ) : (
              <Moon size={16} strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {/* Centered Auth Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-[400px] bg-white/75 dark:bg-[#141415]/55 backdrop-blur-xl border border-black/[0.08] dark:border-white/[0.12] rounded-[16px] p-6 sm:p-8 shadow-[0_8px_30px_rgba(0,0,0,0.12)] page-enter">
          <div className="mb-6">
            <h1 className="text-[24px] font-medium tracking-[-0.02em] leading-[1.2] text-[#171717] dark:text-[#ededed]">
              {isLogin ? t.auth.signInTitle : t.auth.registerTitle}
            </h1>
            <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1.5">
              {isLogin ? t.auth.signInSubtitle : t.auth.registerSubtitle}
            </p>
          </div>

          {pendingConfirmEmail && isLogin && (
            <div className="mb-5 p-3.5 rounded-[10px] bg-[#2563eb]/[0.07] dark:bg-[#3b82f6]/[0.12] border border-[#2563eb]/20 dark:border-[#3b82f6]/25 space-y-2">
              <div className="flex items-start gap-2.5">
                <Mail
                  size={16}
                  strokeWidth={1.5}
                  className="text-[#2563eb] dark:text-[#3b82f6] shrink-0 mt-0.5"
                />
                <div className="text-[12px] leading-relaxed text-[#171717] dark:text-[#ededed]">
                  <p className="font-medium">{t.auth.confirmBannerTitle}</p>
                  <p className="text-[#525252] dark:text-[#a1a1a6] mt-0.5">
                    {t.auth.confirmBannerBody}{' '}
                    <span className="font-mono text-[#171717] dark:text-[#ededed] break-all">
                      {pendingConfirmEmail}
                    </span>
                    . {t.auth.confirmBannerHint}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resendCooldown > 0 || resending}
                onClick={handleResendConfirmation}
                className="text-[12px] font-medium text-[#2563eb] dark:text-[#3b82f6] hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed font-mono tabular-nums"
              >
                {resendCooldown > 0
                  ? `${t.auth.resendWait} ${resendCooldown}s`
                  : t.auth.resendEmail}
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <FloatingField
              id="auth-username"
              label={t.auth.username}
              type="text"
              required
              value={formData.username}
              onChange={(e) =>
                setFormData({ ...formData, username: e.target.value })
              }
            />

            {!isLogin && (
              <FloatingField
                id="auth-email"
                label={t.auth.email}
                type="email"
                required
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
              />
            )}

            <FloatingField
              id="auth-password"
              label={t.auth.password}
              type="password"
              required
              showLabel={t.auth.showPassword}
              hideLabel={t.auth.hidePassword}
              value={formData.password}
              onChange={(e) =>
                setFormData({ ...formData, password: e.target.value })
              }
            />

            {!isLogin && (
              <FloatingField
                id="auth-confirm-password"
                label={t.auth.confirmPassword}
                type="password"
                required
                showLabel={t.auth.showPassword}
                hideLabel={t.auth.hidePassword}
                value={formData.rePassword}
                onChange={(e) =>
                  setFormData({ ...formData, rePassword: e.target.value })
                }
              />
            )}

            <button
              type="submit"
              className="w-full h-10 mt-1 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[14px] font-medium transition-colors duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#19191b]"
            >
              {isLogin ? t.auth.signIn : t.auth.createAccount}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-black/[0.08] dark:border-white/[0.08] text-center">
            <button
              type="button"
              onClick={() => setIsLogin(!isLogin)}
              className="text-[13px] font-medium text-[#2563eb] dark:text-[#60a5fa] hover:text-[#1d4ed8] dark:hover:text-[#93c5fd] hover:underline transition-colors duration-150"
            >
              {isLogin ? t.auth.switchToRegister : t.auth.switchToLogin}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;
