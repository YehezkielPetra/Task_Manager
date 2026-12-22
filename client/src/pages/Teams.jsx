import React, { useState, useEffect, useCallback } from 'react';
import Swal from 'sweetalert2';
import { Bell, Plus, Users, Shield, UserPlus, X, LogOut, Trash2, Check } from 'lucide-react';
import api, { decodeJwt } from '../utils/api';
import { useLanguage } from '../utils/i18n';
import HoldButton from '../components/HoldButton';
import RubberSegment from '../components/RubberSegment';

const Teams = ({ token }) => {
  const { t } = useLanguage();
  const [teams, setTeams] = useState([]);
  const [activeTeamId, setActiveTeamId] = useState(null);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [inviteUser, setInviteUser] = useState('');
  const [invitations, setInvitations] = useState([]);

  const currentUser = decodeJwt(token);

  const fetchMyTeams = useCallback(async () => {
    try {
      const res = await api.get('/teams/my-teams', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = res.data || [];
      setTeams(list);
      setActiveTeamId((prev) => {
        if (prev && list.some((x) => x.teamInfo.team_id === prev)) return prev;
        return list.length > 0 ? list[0].teamInfo.team_id : null;
      });
    } catch (err) {
      console.error('Failed to load teams:', err);
    }
  }, [token]);

  const fetchInvitations = useCallback(async () => {
    try {
      const res = await api.get('/teams/invitations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setInvitations(res.data || []);
    } catch (err) {
      console.error('Failed to load invitations:', err);
    }
  }, [token]);

  useEffect(() => {
    fetchMyTeams();
    fetchInvitations();
  }, [fetchMyTeams, fetchInvitations]);

  const activeTeam =
    teams.find((x) => x.teamInfo.team_id === activeTeamId) || teams[0] || null;
  const isLeader =
    Boolean(activeTeam) && activeTeam.teamInfo.leader_id === currentUser?.id;

  const showToast = (icon, title) => {
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon,
      title,
      showConfirmButton: false,
      timer: 1500,
    });
  };

  const handleDisbandTeam = async () => {
    if (!activeTeam) return;
    try {
      await api.delete(`/teams/${activeTeam.teamInfo.team_id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast('success', t.teams.disbandSuccess);
      fetchMyTeams();
    } catch {
      Swal.fire({ icon: 'error', title: t.teams.disbandError });
    }
  };

  const handleLeaveTeam = async () => {
    if (!activeTeam) return;
    const result = await Swal.fire({
      title: t.teams.leaveTitle,
      text: t.teams.leaveText,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#525252',
      confirmButtonText: t.teams.leaveConfirm,
      cancelButtonText: t.board.cancel,
    });

    if (result.isConfirmed) {
      try {
        await api.delete(`/teams/${activeTeam.teamInfo.team_id}/leave`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        showToast('success', t.teams.leftSuccess);
        fetchMyTeams();
      } catch (err) {
        Swal.fire({
          icon: 'error',
          title: t.teams.leaveError,
          text: err.response?.data?.message || '',
        });
      }
    }
  };

  const handleKickMember = async (userId, username) => {
    if (!activeTeam) return;
    const result = await Swal.fire({
      title: t.teams.kickTitle,
      text: `${t.teams.kickText}: ${username}`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#525252',
      confirmButtonText: t.teams.kickConfirm,
      cancelButtonText: t.board.cancel,
    });

    if (result.isConfirmed) {
      try {
        await api.delete(
          `/teams/${activeTeam.teamInfo.team_id}/kick/${userId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        showToast('success', t.teams.kickSuccess);
        fetchMyTeams();
      } catch {
        Swal.fire({ icon: 'error', title: t.teams.kickError });
      }
    }
  };

  const handleCreateTeamTask = async () => {
    if (!activeTeam) return;
    const { value: formValues } = await Swal.fire({
      title: `${t.teams.taskModalTitle} (${activeTeam.teamInfo.team_name})`,
      html:
        `<input id="swal-task-title" class="swal2-input" placeholder="${t.board.taskTitlePlaceholder}">` +
        `<textarea id="swal-task-desc" class="swal2-textarea" placeholder="${t.board.taskDescPlaceholder}"></textarea>`,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonColor: '#2563eb',
      cancelButtonColor: '#525252',
      confirmButtonText: t.board.create,
      cancelButtonText: t.board.cancel,
      preConfirm: () => {
        const title = document.getElementById('swal-task-title').value;
        const desc = document.getElementById('swal-task-desc').value;
        if (!title.trim()) {
          Swal.showValidationMessage(t.teams.taskTitleRequired);
        }
        return { title, desc };
      },
    });

    if (formValues) {
      try {
        await api.post(
          '/tasks',
          {
            title: formValues.title,
            description: formValues.desc,
            team_id: activeTeam.teamInfo.team_id,
            status: 'todo',
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        showToast('success', t.teams.taskCreated);
      } catch {
        Swal.fire({ icon: 'error', title: t.teams.taskError });
      }
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post(
        '/teams/create',
        { teamName: teamNameInput },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setTeamNameInput('');
      setShowCreateForm(false);
      if (res.data?.teamId) setActiveTeamId(res.data.teamId);
      fetchMyTeams();
      showToast('success', t.teams.teamCreated);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: t.teams.teamCreateError,
        text: err.response?.data?.message || '',
      });
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!activeTeam) return;
    try {
      await api.post(
        '/teams/invite',
        { username: inviteUser, teamId: activeTeam.teamInfo.team_id },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const sentTo = inviteUser;
      setInviteUser('');
      showToast('success', `${t.teams.inviteSent} ${sentTo}`);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: t.teams.inviteError,
        text: err.response?.data?.message || '',
      });
    }
  };

  const handleAcceptInvite = async (teamId) => {
    try {
      await api.put(
        '/teams/accept',
        { teamId },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setActiveTeamId(teamId);
      fetchMyTeams();
      fetchInvitations();
      showToast('success', t.teams.joinedTeam);
    } catch {
      Swal.fire({ icon: 'error', title: t.teams.joinError });
    }
  };

  const handleDeclineInvite = async (teamId) => {
    try {
      await api.delete(`/teams/invitations/${teamId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchInvitations();
      showToast('success', t.teams.declinedToast);
    } catch {
      Swal.fire({ icon: 'error', title: t.teams.joinError });
    }
  };

  return (
    <div className="space-y-6 page-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#171717] dark:text-[#ededed]">
            {t.teams.title}
          </h1>
          <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1">
            {t.teams.subtitle}
          </p>
        </div>

        {teams.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="h-9 px-3.5 rounded-[8px] bg-white dark:bg-[#19191b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] text-[#171717] dark:text-[#ededed] border border-black/[0.08] dark:border-white/[0.08] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <Plus size={15} strokeWidth={1.5} />
              <span>{t.teams.newTeam}</span>
            </button>
            <button
              type="button"
              onClick={handleCreateTeamTask}
              className="h-9 px-4 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.98]"
            >
              <Plus size={15} strokeWidth={1.5} />
              <span>{t.teams.createTeamTask}</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Create Additional Team Form */}
      {showCreateForm && teams.length > 0 && (
        <form
          onSubmit={handleCreateTeam}
          className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[12px] p-4 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            placeholder={t.teams.teamNamePlaceholder}
            required
            value={teamNameInput}
            onChange={(e) => setTeamNameInput(e.target.value)}
            className="flex-1 h-9 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[13px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb]"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="h-9 px-4 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-medium"
            >
              {t.teams.createTeam}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="h-9 px-3 rounded-[8px] bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6] text-[13px]"
            >
              {t.board.cancel}
            </button>
          </div>
        </form>
      )}

      {/* Pending Invitations (Accept + Decline) */}
      {invitations.length > 0 && (
        <section className="bg-white dark:bg-[#19191b] border border-[#d97706]/30 rounded-[12px] p-4 space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[#171717] dark:text-[#ededed]">
            <Bell
              size={15}
              strokeWidth={1.5}
              className="text-[#d97706] dark:text-[#f59e0b]"
            />
            <span>{t.teams.pendingInvites}</span>
          </div>
          <div className="space-y-2">
            {invitations.map((inv) => (
              <div
                key={inv.team_id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.06] dark:border-white/[0.06]"
              >
                <span className="text-[13px] text-[#525252] dark:text-[#a1a1a6]">
                  {t.teams.invitePrompt}{' '}
                  <span className="font-medium text-[#171717] dark:text-[#ededed]">
                    {inv.team_name}
                  </span>
                </span>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleDeclineInvite(inv.team_id)}
                    className="h-8 px-3 rounded-[6px] bg-white dark:bg-[#19191b] hover:bg-[#dc2626]/[0.08] text-[#525252] dark:text-[#a1a1a6] hover:text-[#dc2626] dark:hover:text-[#e5484d] border border-black/[0.08] dark:border-white/[0.08] text-[12px] font-medium transition-colors duration-150"
                  >
                    {t.teams.decline}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAcceptInvite(inv.team_id)}
                    className="h-8 px-3 rounded-[6px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[12px] font-medium transition-colors duration-150"
                  >
                    {t.teams.accept}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Multi-Team Selector Tabs */}
      {teams.length > 1 && (
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[12px] text-[#737373] dark:text-[#85858b]">
            {t.teams.yourTeams}:
          </span>
          <div className="overflow-x-auto max-w-full">
            <RubberSegment
              aria-label={t.teams.yourTeams}
              items={teams.map((tm) => ({
                value: String(tm.teamInfo.team_id),
                label: tm.teamInfo.team_name,
              }))}
              value={activeTeam ? String(activeTeam.teamInfo.team_id) : ''}
              onChange={(val) => setActiveTeamId(Number(val))}
              size="sm"
              radius={9}
              inset={3}
              equalSlots={false}
            />
          </div>
        </div>
      )}

      {activeTeam ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Team Members Card */}
          <section className="lg:col-span-2 bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div>
                <h2 className="text-[18px] font-medium text-[#171717] dark:text-[#ededed]">
                  {activeTeam.teamInfo.team_name}
                </h2>
                <p className="text-[12px] text-[#737373] dark:text-[#85858b] mt-0.5 font-mono tabular-nums">
                  {activeTeam.members.length} {t.teams.members.toLowerCase()}
                </p>
              </div>

              {isLeader ? (
                <HoldButton
                  doneLabel={t.teams.disbandedLabel}
                  icon={<Trash2 size={13} strokeWidth={1.5} />}
                  doneIcon={<Check size={13} strokeWidth={1.75} />}
                  backgroundColor="#27272a"
                  fillColor="#dc2626"
                  textColor="#f5f5f5"
                  fillTextColor="#ffffff"
                  size="sm"
                  radius={8}
                  holdTime={1600}
                  wave
                  glow
                  resetAfter={1000}
                  onHold={handleDisbandTeam}
                  onTap={() => showToast('info', t.teams.holdToDisband)}
                >
                  {t.teams.holdToDisband}
                </HoldButton>
              ) : (
                <button
                  type="button"
                  onClick={handleLeaveTeam}
                  className="h-8 px-3 rounded-[6px] text-[12px] font-medium text-[#dc2626] dark:text-[#e5484d] hover:bg-[#dc2626]/[0.08] inline-flex items-center gap-1.5 transition-colors duration-150"
                >
                  <LogOut size={13} strokeWidth={1.5} />
                  <span>{t.teams.leaveTeam}</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {activeTeam.members.map((m) => (
                <div
                  key={m.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {m.photo_profile ? (
                      <img
                        src={m.photo_profile}
                        alt={m.username}
                        className="w-9 h-9 rounded-full object-cover border border-black/[0.08] dark:border-white/[0.08] shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[13px] font-medium uppercase shrink-0">
                        {(m.username || 'U')[0]}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[#171717] dark:text-[#ededed] truncate">
                        {m.username}
                      </p>
                      <p className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
                        USR-{String(m.id).slice(0, 6)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[12px] px-2 py-0.5 rounded-[4px] ${
                        m.role === 'leader'
                          ? 'bg-[#2563eb]/[0.1] text-[#2563eb] dark:text-[#3b82f6] font-medium'
                          : 'bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6]'
                      }`}
                    >
                      {m.role === 'leader' ? t.teams.leader : t.teams.member}
                    </span>

                    {isLeader && m.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleKickMember(m.id, m.username)}
                        aria-label={t.teams.kickMember}
                        title={t.teams.kickMember}
                        className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:bg-[#dc2626]/[0.08] hover:text-[#dc2626] dark:hover:text-[#e5484d] transition-colors duration-150"
                      >
                        <X size={14} strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Invite / Role Card */}
          <section className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
            {isLeader ? (
              <form onSubmit={handleInvite} className="space-y-4">
                <div className="flex items-center gap-2">
                  <UserPlus
                    size={16}
                    strokeWidth={1.5}
                    className="text-[#737373] dark:text-[#85858b]"
                  />
                  <h3 className="text-[15px] font-medium text-[#171717] dark:text-[#ededed]">
                    {t.teams.inviteTitle}
                  </h3>
                </div>
                <p className="text-[13px] text-[#525252] dark:text-[#a1a1a6]">
                  {t.teams.inviteHint}
                </p>
                <input
                  type="text"
                  placeholder={t.teams.invitePlaceholder}
                  required
                  value={inviteUser}
                  onChange={(e) => setInviteUser(e.target.value)}
                  className="w-full h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
                />
                <button
                  type="submit"
                  className="w-full h-9 rounded-[8px] bg-[#171717] dark:bg-[#ededed] hover:bg-[#2e2e2e] dark:hover:bg-white text-white dark:text-[#171717] text-[13px] font-medium transition-colors duration-150 active:scale-[0.98]"
                >
                  {t.teams.sendInvite}
                </button>
              </form>
            ) : (
              <div className="space-y-2 py-2">
                <div className="flex items-center gap-2">
                  <Shield
                    size={16}
                    strokeWidth={1.5}
                    className="text-[#737373] dark:text-[#85858b]"
                  />
                  <h3 className="text-[15px] font-medium text-[#171717] dark:text-[#ededed]">
                    {t.teams.memberRoleTitle}
                  </h3>
                </div>
                <p className="text-[13px] text-[#525252] dark:text-[#a1a1a6]">
                  {t.teams.memberRoleHint} ({activeTeam.teamInfo.leader_name})
                </p>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[14px] p-8 sm:p-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
          <div className="w-11 h-11 rounded-[10px] bg-[#f4f4f5] dark:bg-[#232325] border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-center mx-auto mb-4 text-[#737373] dark:text-[#85858b]">
            <Users size={20} strokeWidth={1.5} />
          </div>
          <h2 className="text-[18px] font-medium text-[#171717] dark:text-[#ededed]">
            {t.teams.emptyTitle}
          </h2>
          <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1.5 mb-6 max-w-sm mx-auto">
            {t.teams.emptySubtitle}
          </p>

          <form
            onSubmit={handleCreateTeam}
            className="max-w-md mx-auto flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              placeholder={t.teams.teamNamePlaceholder}
              required
              value={teamNameInput}
              onChange={(e) => setTeamNameInput(e.target.value)}
              className="flex-1 h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
            />
            <button
              type="submit"
              className="h-10 px-5 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[14px] font-medium transition-colors duration-150 active:scale-[0.98] shrink-0"
            >
              {t.teams.createTeam}
            </button>
          </form>
        </section>
      )}
    </div>
  );
};

export default Teams;
