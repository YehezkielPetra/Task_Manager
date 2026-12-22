import React, { useState, useRef, useEffect } from 'react';
import Webcam from 'react-webcam';
import Swal from 'sweetalert2';
import {
  Upload,
  Camera,
  Trash2,
  X,
  Eye,
  EyeOff,
  Save,
  Check,
  ShieldCheck,
} from 'lucide-react';
import api from '../utils/api';
import { useLanguage } from '../utils/i18n';
import HoldButton from '../components/HoldButton';

const compressAvatar = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minDim = Math.min(img.width, img.height);
      const sx = (img.width - minDim) / 2;
      const sy = (img.height - minDim) / 2;
      ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

const Profile = ({ user, setUser, token }) => {
  const { t } = useLanguage();
  const [originalEmail, setOriginalEmail] = useState(user?.email || '');
  const [formData, setFormData] = useState({
    username: user?.username || '',
    email: user?.email || '',
    photo: user?.photo || '',
    password: '',
    currentPassword: '',
  });
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const webcamRef = useRef(null);

  // Sync latest profile (including email) from backend
  useEffect(() => {
    const loadMe = async () => {
      try {
        const res = await api.get('/user/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        setOriginalEmail(res.data.email || '');
        setFormData((prev) => ({
          ...prev,
          username: res.data.username || prev.username,
          email: res.data.email || '',
          photo: res.data.photo || '',
        }));
      } catch (err) {
        console.error('Failed to load profile:', err);
      }
    };
    loadMe();
  }, [token]);

  const emailChanged =
    formData.email.trim().toLowerCase() !== originalEmail.trim().toLowerCase();
  const passwordChanged = formData.password.trim().length > 0;
  const requiresCurrentPassword = emailChanged || passwordChanged;

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const compressed = await compressAvatar(reader.result);
        setFormData((prev) => ({ ...prev, photo: compressed }));
      };
      reader.readAsDataURL(file);
    }
  };

  const capture = async () => {
    const imageSrc = webcamRef.current?.getScreenshot();
    if (imageSrc) {
      const compressed = await compressAvatar(imageSrc);
      setFormData((prev) => ({ ...prev, photo: compressed }));
      setIsCameraOpen(false);
      Swal.fire({
        icon: 'success',
        title: t.profile.capturedToast,
        timer: 1000,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      });
    }
  };

  const handleUpdate = async () => {
    if (!formData.username.trim()) {
      Swal.fire({
        icon: 'error',
        title: t.profile.updateErrorTitle,
        text: t.profile.username,
      });
      return;
    }

    if (requiresCurrentPassword && !formData.currentPassword) {
      Swal.fire({
        icon: 'warning',
        title: t.profile.currentPassword,
        text: t.profile.currentPasswordRequiredNotice,
        confirmButtonColor: '#2563eb',
      });
      return;
    }

    try {
      setSaving(true);
      const res = await api.put(
        '/user/update',
        {
          username: formData.username.trim(),
          email: formData.email.trim(),
          photo: formData.photo || null,
          password: formData.password || null,
          current_password: formData.currentPassword || null,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const updatedUser = res.data?.user || {
        ...user,
        username: formData.username.trim(),
        email: formData.email.trim(),
        photo: formData.photo || null,
      };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setOriginalEmail(updatedUser.email || '');

      Swal.fire({
        icon: 'success',
        title: t.profile.updatedTitle,
        text: t.profile.updatedText,
        timer: 1400,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      });

      setFormData((prev) => ({
        ...prev,
        password: '',
        currentPassword: '',
      }));
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: t.profile.updateErrorTitle,
        text: err.response?.data?.message || t.profile.updateErrorText,
        confirmButtonColor: '#dc2626',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTapHint = () => {
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'info',
      title: t.profile.holdHintToast,
      timer: 1600,
      showConfirmButton: false,
    });
  };

  return (
    <div className="max-w-xl space-y-6 page-enter">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#171717] dark:text-[#ededed]">
          {t.profile.title}
        </h1>
        <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1">
          {t.profile.subtitle}
        </p>
      </div>

      <form
        onSubmit={(e) => e.preventDefault()}
        className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-6 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
      >
        {/* Avatar Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-black/[0.06] dark:border-white/[0.06]">
          {formData.photo ? (
            <img
              src={formData.photo}
              className="w-20 h-20 rounded-full object-cover border border-black/[0.08] dark:border-white/[0.12] shrink-0"
              alt={formData.username || 'Profile'}
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-[#2563eb] text-white flex items-center justify-center text-[28px] font-medium uppercase shrink-0">
              {(formData.username || 'U')[0]}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label className="h-9 px-3.5 rounded-[8px] bg-[#f4f4f5] dark:bg-[#232325] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-[#171717] dark:text-[#ededed] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors duration-150">
              <Upload size={14} strokeWidth={1.5} />
              <span>{t.profile.chooseFile}</span>
              <input
                type="file"
                className="hidden"
                accept="image/*"
                onChange={handleFileUpload}
              />
            </label>

            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              className="h-9 px-3.5 rounded-[8px] bg-[#f4f4f5] dark:bg-[#232325] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-[#171717] dark:text-[#ededed] text-[13px] font-medium inline-flex items-center gap-2 transition-colors duration-150"
            >
              <Camera size={14} strokeWidth={1.5} />
              <span>{t.profile.liveCamera}</span>
            </button>

            {formData.photo && (
              <button
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, photo: '' }))}
                className="h-9 px-3 rounded-[8px] text-[#dc2626] dark:text-[#e5484d] hover:bg-[#dc2626]/[0.08] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
              >
                <Trash2 size={14} strokeWidth={1.5} />
                <span>{t.profile.removePhoto}</span>
              </button>
            )}
          </div>
        </div>

        {/* Inputs */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
              {t.profile.username}
            </label>
            <input
              type="text"
              required
              value={formData.username}
              onChange={(e) =>
                setFormData({ ...formData, username: e.target.value })
              }
              className="w-full h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
              {t.profile.email}
            </label>
            <input
              type="email"
              required
              value={formData.email}
              onChange={(e) =>
                setFormData({ ...formData, email: e.target.value })
              }
              className="w-full h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
              {t.profile.newPassword}
            </label>
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                placeholder={t.profile.passwordPlaceholder}
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                className="w-full h-10 pl-3 pr-10 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                aria-label={
                  showNewPassword ? t.auth.hidePassword : t.auth.showPassword
                }
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150"
              >
                {showNewPassword ? (
                  <EyeOff size={16} strokeWidth={1.5} />
                ) : (
                  <Eye size={16} strokeWidth={1.5} />
                )}
              </button>
            </div>
          </div>

          {/* Current Password Verification Field (required when changing email or password) */}
          <div
            className={`space-y-1.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.06] ${
              requiresCurrentPassword ? '' : 'opacity-80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label className="text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6] inline-flex items-center gap-1.5">
                <ShieldCheck
                  size={14}
                  strokeWidth={1.5}
                  className={
                    requiresCurrentPassword
                      ? 'text-[#2563eb] dark:text-[#3b82f6]'
                      : 'text-[#737373] dark:text-[#85858b]'
                  }
                />
                <span>{t.profile.currentPassword}</span>
              </label>
              {requiresCurrentPassword && (
                <span className="text-[11px] font-medium text-[#2563eb] dark:text-[#3b82f6]">
                  *
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type={showCurrentPassword ? 'text' : 'password'}
                placeholder={t.profile.currentPasswordPlaceholder}
                required={requiresCurrentPassword}
                value={formData.currentPassword}
                onChange={(e) =>
                  setFormData({ ...formData, currentPassword: e.target.value })
                }
                className={`w-full h-10 pl-3 pr-10 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border text-[14px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150 ${
                  requiresCurrentPassword
                    ? 'border-[#2563eb]/50 dark:border-[#3b82f6]/50'
                    : 'border-black/[0.1] dark:border-white/[0.1]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((v) => !v)}
                aria-label={
                  showCurrentPassword
                    ? t.auth.hidePassword
                    : t.auth.showPassword
                }
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150"
              >
                {showCurrentPassword ? (
                  <EyeOff size={16} strokeWidth={1.5} />
                ) : (
                  <Eye size={16} strokeWidth={1.5} />
                )}
              </button>
            </div>
            {requiresCurrentPassword && (
              <p className="text-[12px] text-[#525252] dark:text-[#a1a1a6]">
                {t.profile.currentPasswordRequiredNotice}
              </p>
            )}
          </div>
        </div>

        {/* Hold to Save Changes (React Bits HoldButton) */}
        <div className="pt-2 flex justify-end">
          <HoldButton
            doneLabel={t.profile.savedLabel}
            icon={<Save size={15} strokeWidth={1.5} />}
            doneIcon={<Check size={15} strokeWidth={1.75} />}
            backgroundColor="#27272a"
            fillColor="#2563eb"
            textColor="#f5f5f5"
            fillTextColor="#ffffff"
            size="md"
            radius={10}
            fillDirection="right"
            holdTime={1500}
            releaseTime={200}
            pressScale={0.97}
            wave
            waveAmplitude={6}
            glow
            resetAfter={1200}
            disabled={
              saving ||
              !formData.username.trim() ||
              (requiresCurrentPassword && !formData.currentPassword)
            }
            onHold={handleUpdate}
            onTap={handleTapHint}
          >
            {t.profile.holdToSave}
          </HoldButton>
        </div>
      </form>

      {/* Camera Modal */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-6 max-w-sm w-full">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[16px] font-medium text-[#171717] dark:text-[#ededed]">
                {t.profile.captureTitle}
              </h2>
              <button
                type="button"
                onClick={() => setIsCameraOpen(false)}
                aria-label={t.profile.cancel}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325]"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
            <div className="rounded-[10px] overflow-hidden mb-5 border border-black/[0.08] dark:border-white/[0.08]">
              <Webcam
                audio={false}
                ref={webcamRef}
                screenshotFormat="image/jpeg"
                width="100%"
                videoConstraints={{ facingMode: 'user' }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCameraOpen(false)}
                className="h-9 px-4 rounded-[8px] bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6] text-[13px] font-medium"
              >
                {t.profile.cancel}
              </button>
              <button
                type="button"
                onClick={capture}
                className="h-9 px-4 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-medium"
              >
                {t.profile.capture}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;
