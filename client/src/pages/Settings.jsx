import React from 'react';
import Swal from 'sweetalert2';
import { Moon, Sun, Globe, Trash2, Check } from 'lucide-react';
import api from '../utils/api';
import { useLanguage } from '../utils/i18n';
import HoldButton from '../components/HoldButton';
import RubberSegment from '../components/RubberSegment';

const Settings = ({ token, onLogout, isDarkMode, setIsDarkMode }) => {
  const { lang, setLang, t } = useLanguage();

  const handleDeleteAccount = async () => {
    try {
      await api.delete('/user', {
        headers: { Authorization: `Bearer ${token}` },
      });
      await Swal.fire({
        icon: 'success',
        title: t.settings.deletedTitle,
        text: t.settings.deletedText,
        timer: 1400,
        showConfirmButton: false,
      });
      onLogout();
    } catch {
      Swal.fire({ icon: 'error', title: t.settings.deleteError });
    }
  };

  return (
    <div className="max-w-xl space-y-6 page-enter">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#171717] dark:text-[#ededed]">
          {t.settings.title}
        </h1>
        <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1">
          {t.settings.subtitle}
        </p>
      </div>

      {/* Preferences */}
      <section className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
        <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#ededed] mb-5">
          {t.settings.preferencesTitle}
        </h2>

        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          {/* Appearance */}
          <div className="pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[14px] font-medium text-[#171717] dark:text-[#ededed]">
                {t.settings.appearanceLabel}
              </p>
              <p className="text-[13px] text-[#737373] dark:text-[#85858b] mt-0.5">
                {t.settings.appearanceDesc}
              </p>
            </div>
            <div className="self-start sm:self-auto shrink-0">
              <RubberSegment
                aria-label={t.settings.appearanceLabel}
                items={[
                  {
                    value: 'light',
                    label: t.settings.lightMode,
                    icon: <Sun size={14} strokeWidth={1.5} />,
                  },
                  {
                    value: 'dark',
                    label: t.settings.darkMode,
                    icon: <Moon size={14} strokeWidth={1.5} />,
                  },
                ]}
                value={isDarkMode ? 'dark' : 'light'}
                onChange={(val) => setIsDarkMode(val === 'dark')}
                size="md"
                radius={11}
                inset={3}
              />
            </div>
          </div>

          {/* Language */}
          <div className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[14px] font-medium text-[#171717] dark:text-[#ededed] flex items-center gap-2">
                <Globe
                  size={15}
                  strokeWidth={1.5}
                  className="text-[#737373] dark:text-[#85858b]"
                />
                <span>{t.settings.languageLabel}</span>
              </p>
              <p className="text-[13px] text-[#737373] dark:text-[#85858b] mt-0.5">
                {t.settings.languageDesc}
              </p>
            </div>
            <div className="self-start sm:self-auto shrink-0">
              <RubberSegment
                aria-label={t.settings.languageLabel}
                items={[
                  { value: 'en', label: 'English' },
                  { value: 'id', label: 'Indonesia' },
                ]}
                value={lang}
                onChange={(val) => setLang(val)}
                size="md"
                radius={11}
                inset={3}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Danger Zone */}
      <section className="bg-white dark:bg-[#19191b] border border-[#dc2626]/25 dark:border-[#e5484d]/25 rounded-[14px] p-6">
        <h2 className="text-[15px] font-medium text-[#dc2626] dark:text-[#e5484d]">
          {t.settings.dangerTitle}
        </h2>
        <p className="text-[13px] text-[#525252] dark:text-[#a1a1a6] mt-1.5 mb-5">
          {t.settings.dangerDesc}
        </p>
        <HoldButton
          doneLabel={t.settings.deletedLabel}
          icon={<Trash2 size={14} strokeWidth={1.5} />}
          doneIcon={<Check size={14} strokeWidth={1.75} />}
          backgroundColor="#27272a"
          fillColor="#dc2626"
          textColor="#f5f5f5"
          fillTextColor="#ffffff"
          size="md"
          radius={10}
          holdTime={2000}
          wave
          glow
          resetAfter={1500}
          onHold={handleDeleteAccount}
          onTap={() =>
            Swal.fire({
              toast: true,
              position: 'top-end',
              icon: 'info',
              title: t.settings.holdToDelete,
              timer: 1500,
              showConfirmButton: false,
            })
          }
        >
          {t.settings.holdToDelete}
        </HoldButton>
      </section>
    </div>
  );
};

export default Settings;
