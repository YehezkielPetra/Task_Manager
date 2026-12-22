import { supabase } from './supabase';

const isId = () => localStorage.getItem('lang') === 'id';

function apiError(status, enMsg, idMsg) {
  const err = new Error(isId() ? idMsg || enMsg : enMsg);
  err.response = {
    status,
    data: { message: isId() ? idMsg || enMsg : enMsg },
  };
  return err;
}

async function requireUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.dispatchEvent(new CustomEvent('taskflow:unauthorized'));
    throw apiError(401, 'Session expired', 'Sesi berakhir');
  }
  return user;
}

async function getProfile(userId) {
  const { data } = await supabase
    .from('profiles')
    .select('id, username, email, photo_profile')
    .eq('id', userId)
    .maybeSingle();
  return data;
}

async function enrichTasks(rawTasks) {
  if (!rawTasks || rawTasks.length === 0) return [];
  const taskIds = rawTasks.map((t) => t.id);
  const userIds = Array.from(
    new Set(
      rawTasks.flatMap((t) => [t.creator_id, t.assignee_id].filter(Boolean))
    )
  );
  const teamIds = Array.from(
    new Set(rawTasks.map((t) => t.team_id).filter(Boolean))
  );

  const [profilesRes, teamsRes, subtasksRes, commentsRes] = await Promise.all([
    userIds.length
      ? supabase
          .from('profiles')
          .select('id, username')
          .in('id', userIds)
      : Promise.resolve({ data: [] }),
    teamIds.length
      ? supabase.from('teams').select('id, name').in('id', teamIds)
      : Promise.resolve({ data: [] }),
    supabase.from('subtasks').select('task_id, is_done').in('task_id', taskIds),
    supabase.from('task_comments').select('task_id').in('task_id', taskIds),
  ]);

  const userMap = Object.fromEntries(
    (profilesRes.data || []).map((u) => [u.id, u.username])
  );
  const teamMap = Object.fromEntries(
    (teamsRes.data || []).map((tm) => [tm.id, tm.name])
  );

  const stMap = {};
  (subtasksRes.data || []).forEach((s) => {
    if (!stMap[s.task_id]) stMap[s.task_id] = { total: 0, done: 0 };
    stMap[s.task_id].total += 1;
    if (s.is_done) stMap[s.task_id].done += 1;
  });

  const cmMap = {};
  (commentsRes.data || []).forEach((c) => {
    cmMap[c.task_id] = (cmMap[c.task_id] || 0) + 1;
  });

  return rawTasks.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority || 'medium',
    tags: Array.isArray(t.tags) ? t.tags : [],
    due_date: t.due_date || null,
    creator_id: t.creator_id,
    creator_name: userMap[t.creator_id] || null,
    team_id: t.team_id,
    team_name: t.team_id ? teamMap[t.team_id] || null : null,
    assignee_id: t.assignee_id,
    assignee_name: t.assignee_id ? userMap[t.assignee_id] || null : null,
    subtasks_total: stMap[t.id]?.total || 0,
    subtasks_done: stMap[t.id]?.done || 0,
    comments_count: cmMap[t.id] || 0,
    created_at: t.created_at,
  }));
}

function localizeNotification(msg) {
  if (!isId()) return msg;
  if (msg.includes(' invited you to join ')) {
    const [actor, rest] = msg.split(' invited you to join ');
    return `${actor} mengundang Anda bergabung ke ${rest}`;
  }
  if (msg.includes(' assigned you ')) {
    const [actor, rest] = msg.split(' assigned you ');
    return `${actor} menugaskan ${rest} kepada Anda`;
  }
  if (msg.includes(' commented on ')) {
    const [actor, rest] = msg.split(' commented on ');
    return `${actor} mengomentari ${rest}`;
  }
  return msg;
}

async function fetchMyTeams(userId) {
  const { data: memberships, error } = await supabase
    .from('team_members')
    .select('team_id, role')
    .eq('user_id', userId)
    .eq('status', 'accepted');
  if (error) throw apiError(500, error.message);
  if (!memberships || memberships.length === 0) return [];

  const teamIds = memberships.map((m) => m.team_id);
  const [teamsRes, allMembersRes] = await Promise.all([
    supabase
      .from('teams')
      .select('id, name, leader_id')
      .in('id', teamIds)
      .order('id', { ascending: true }),
    supabase
      .from('team_members')
      .select('team_id, user_id, role, status')
      .in('team_id', teamIds)
      .eq('status', 'accepted'),
  ]);

  const allUserIds = Array.from(
    new Set([
      ...(teamsRes.data || []).map((t) => t.leader_id),
      ...(allMembersRes.data || []).map((m) => m.user_id),
    ])
  );
  const { data: profiles } = allUserIds.length
    ? await supabase
        .from('profiles')
        .select('id, username, photo_profile')
        .in('id', allUserIds)
    : { data: [] };
  const profileMap = Object.fromEntries((profiles || []).map((p) => [p.id, p]));

  return (teamsRes.data || []).map((tm) => {
    const members = (allMembersRes.data || [])
      .filter((m) => m.team_id === tm.id)
      .map((m) => {
        const p = profileMap[m.user_id];
        return {
          id: m.user_id,
          username: p?.username || 'User',
          photo_profile: p?.photo_profile || null,
          role: m.role,
        };
      });
    return {
      teamInfo: {
        team_id: tm.id,
        team_name: tm.name,
        leader_id: tm.leader_id,
        leader_name: profileMap[tm.leader_id]?.username || 'Leader',
      },
      members,
    };
  });
}

const api = {
  async get(path) {
    const user = await requireUser();

    if (path === '/user/me') {
      const prof = await getProfile(user.id);
      return {
        data: {
          id: user.id,
          username: prof?.username || user.email?.split('@')[0] || 'User',
          email: prof?.email || user.email || '',
          photo: prof?.photo_profile || null,
        },
      };
    }

    if (path === '/tasks') {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (error) throw apiError(500, error.message);
      return { data: await enrichTasks(data) };
    }

    if (path === '/tasks/personal') {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .is('team_id', null)
        .eq('creator_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (error) throw apiError(500, error.message);
      return { data: await enrichTasks(data) };
    }

    if (path === '/tasks/team') {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .not('team_id', 'is', null)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (error) throw apiError(500, error.message);
      return { data: await enrichTasks(data) };
    }

    let m = path.match(/^\/tasks\/(\d+)\/subtasks$/);
    if (m) {
      const { data, error } = await supabase
        .from('subtasks')
        .select('id, title, is_done')
        .eq('task_id', Number(m[1]))
        .order('id', { ascending: true });
      if (error) throw apiError(500, error.message);
      return { data: data || [] };
    }

    m = path.match(/^\/tasks\/(\d+)\/comments$/);
    if (m) {
      const { data, error } = await supabase
        .from('task_comments')
        .select('id, user_id, body, created_at')
        .eq('task_id', Number(m[1]))
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });
      if (error) throw apiError(500, error.message);
      const uids = Array.from(new Set((data || []).map((c) => c.user_id)));
      const { data: profs } = uids.length
        ? await supabase
            .from('profiles')
            .select('id, username, photo_profile')
            .in('id', uids)
        : { data: [] };
      const pMap = Object.fromEntries((profs || []).map((p) => [p.id, p]));
      return {
        data: (data || []).map((c) => ({
          id: c.id,
          user_id: c.user_id,
          username: pMap[c.user_id]?.username || 'User',
          photo: pMap[c.user_id]?.photo_profile || null,
          body: c.body,
          created_at: c.created_at,
        })),
      };
    }

    if (path === '/teams/my-teams') {
      return { data: await fetchMyTeams(user.id) };
    }

    if (path === '/teams/my-team') {
      const teams = await fetchMyTeams(user.id);
      if (teams.length === 0) return { data: { hasTeam: false, teams: [] } };
      return {
        data: {
          hasTeam: true,
          teamInfo: teams[0].teamInfo,
          members: teams[0].members,
          teams,
        },
      };
    }

    if (path === '/teams/invitations') {
      const { data, error } = await supabase
        .from('team_members')
        .select('team_id, teams(name)')
        .eq('user_id', user.id)
        .eq('status', 'pending');
      if (error) throw apiError(500, error.message);
      return {
        data: (data || []).map((row) => ({
          team_id: row.team_id,
          team_name: row.teams?.name || 'Team',
        })),
      };
    }

    if (path === '/notifications') {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(20);
      if (error) throw apiError(500, error.message);
      const items = (data || []).map((n) => ({
        ...n,
        message: localizeNotification(n.message),
      }));
      return {
        data: {
          unread_count: items.filter((n) => !n.is_read).length,
          items,
        },
      };
    }

    throw apiError(404, `Unknown GET endpoint: ${path}`);
  },

  async post(path, body = {}) {
    if (path === '/register') {
      const username = (body.username || '').trim();
      const email = (body.email || '').trim();
      const password = body.password || '';
      if (!username || !email || !password) {
        throw apiError(400, 'All fields are required', 'Semua field wajib diisi');
      }
      if (password.length < 6) {
        throw apiError(
          400,
          'Password must be at least 6 characters',
          'Kata sandi minimal 6 karakter'
        );
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { username },
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        throw apiError(400, error.message, error.message);
      }
      return {
        data: {
          message: 'Account created',
          email,
          needsEmailConfirm: !data.session,
        },
      };
    }

    if (path === '/login') {
      const identifier = (body.username || '').trim();
      const password = body.password || '';
      if (!identifier || !password) {
        throw apiError(400, 'All fields are required', 'Semua field wajib diisi');
      }

      let email = identifier;
      if (!identifier.includes('@')) {
        const { data: resolved } = await supabase.rpc('resolve_login_email', {
          p_identifier: identifier,
        });
        if (!resolved) {
          throw apiError(404, 'User not found', 'User tidak ditemukan');
        }
        email = resolved;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.session || !data.user) {
        const msg = error?.message || 'Incorrect password';
        if (msg.toLowerCase().includes('email not confirmed')) {
          const e = apiError(
            401,
            'Please confirm your email address before signing in',
            'Silakan konfirmasi email Anda terlebih dahulu sebelum masuk'
          );
          e.response.data.code = 'EMAIL_NOT_CONFIRMED';
          e.response.data.email = email;
          throw e;
        }
        throw apiError(401, 'Incorrect password', 'Password salah');
      }

      const prof = await getProfile(data.user.id);
      return {
        data: {
          token: data.session.access_token,
          user: {
            id: data.user.id,
            username: prof?.username || data.user.email?.split('@')[0] || 'User',
            email: prof?.email || data.user.email || '',
            photo: prof?.photo_profile || null,
          },
        },
      };
    }

    if (path === '/resend-confirmation') {
      const email = (body.email || '').trim();
      if (!email) {
        throw apiError(400, 'Email is required', 'Email wajib diisi');
      }
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw apiError(400, error.message, error.message);
      return { data: { message: 'Confirmation email resent' } };
    }

    const user = await requireUser();
    const myProfile = await getProfile(user.id);
    const myName = myProfile?.username || 'Someone';

    if (path === '/tasks') {
      if (!body.title?.trim()) {
        throw apiError(400, 'Task title is required', 'Judul tugas wajib diisi');
      }
      const { data, error } = await supabase
        .from('tasks')
        .insert({
          title: body.title.trim(),
          description: body.description || null,
          status: (body.status || 'todo').toLowerCase().trim(),
          priority: (body.priority || 'medium').toLowerCase().trim(),
          tags: Array.isArray(body.tags) ? body.tags : [],
          due_date: body.due_date || null,
          creator_id: user.id,
          team_id: body.team_id || null,
          assignee_id: body.team_id && body.assignee_id ? body.assignee_id : null,
        })
        .select('id, title')
        .single();
      if (error) throw apiError(400, error.message);

      if (body.team_id && body.assignee_id && body.assignee_id !== user.id) {
        await supabase.from('notifications').insert({
          user_id: body.assignee_id,
          kind: 'assign',
          message: `${myName} assigned you TSK-${data.id}: ${data.title}`,
          target_page: 'tasks',
        });
      }
      return { data: { message: 'Task Created Successfully', id: data.id } };
    }

    let m = path.match(/^\/tasks\/(\d+)\/subtasks$/);
    if (m) {
      const { data, error } = await supabase
        .from('subtasks')
        .insert({
          task_id: Number(m[1]),
          title: (body.title || '').trim(),
          is_done: false,
        })
        .select('id, title, is_done')
        .single();
      if (error) throw apiError(400, error.message);
      return { data };
    }

    m = path.match(/^\/tasks\/(\d+)\/comments$/);
    if (m) {
      const taskId = Number(m[1]);
      const { data, error } = await supabase
        .from('task_comments')
        .insert({
          task_id: taskId,
          user_id: user.id,
          body: (body.body || '').trim(),
        })
        .select('id, user_id, body, created_at')
        .single();
      if (error) throw apiError(400, error.message);

      const { data: taskRow } = await supabase
        .from('tasks')
        .select('id, title, creator_id, assignee_id')
        .eq('id', taskId)
        .maybeSingle();
      if (taskRow) {
        const recipients = new Set(
          [taskRow.creator_id, taskRow.assignee_id].filter(Boolean)
        );
        recipients.delete(user.id);
        for (const uid of recipients) {
          await supabase.from('notifications').insert({
            user_id: uid,
            kind: 'comment',
            message: `${myName} commented on TSK-${taskRow.id}: ${taskRow.title}`,
            target_page: 'tasks',
          });
        }
      }

      return {
        data: {
          ...data,
          username: myName,
          photo: myProfile?.photo_profile || null,
        },
      };
    }

    if (path === '/teams/create') {
      if (!body.teamName?.trim()) {
        throw apiError(400, 'Team name is required', 'Nama tim harus diisi');
      }
      const { data, error } = await supabase
        .from('teams')
        .insert({ name: body.teamName.trim(), leader_id: user.id })
        .select('id')
        .single();
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Team created', teamId: data.id } };
    }

    if (path === '/teams/invite') {
      const targetUsername = (body.username || '').trim();
      const teamId = Number(body.teamId);
      if (!targetUsername) {
        throw apiError(400, 'Username is required', 'Username harus diisi');
      }
      const { data: target } = await supabase
        .from('profiles')
        .select('id, username')
        .ilike('username', targetUsername)
        .maybeSingle();
      if (!target) {
        throw apiError(404, 'Username not found', 'Username tidak ditemukan');
      }
      if (target.id === user.id) {
        throw apiError(
          400,
          'You cannot invite yourself',
          'Tidak bisa mengundang diri sendiri'
        );
      }
      const { error } = await supabase.from('team_members').upsert(
        {
          team_id: teamId,
          user_id: target.id,
          status: 'pending',
          role: 'member',
        },
        { onConflict: 'team_id,user_id', ignoreDuplicates: true }
      );
      if (error) throw apiError(403, error.message);

      const { data: tm } = await supabase
        .from('teams')
        .select('name')
        .eq('id', teamId)
        .maybeSingle();
      await supabase.from('notifications').insert({
        user_id: target.id,
        kind: 'invite',
        message: `${myName} invited you to join ${tm?.name || 'a team'}`,
        target_page: 'teams',
      });
      return { data: { message: `Invitation sent to ${target.username}` } };
    }

    throw apiError(404, `Unknown POST endpoint: ${path}`);
  },

  async put(path, body = {}) {
    const user = await requireUser();
    const myProfile = await getProfile(user.id);

    if (path === '/user/update') {
      const newUsername = (body.username || '').trim();
      if (!newUsername) {
        throw apiError(
          400,
          'Username cannot be empty',
          'Username tidak boleh kosong'
        );
      }
      const currentEmail = myProfile?.email || user.email || '';
      const newEmail =
        body.email !== undefined && body.email !== null
          ? body.email.trim()
          : currentEmail;
      const emailChanged = newEmail.toLowerCase() !== currentEmail.toLowerCase();
      const passwordChanged = Boolean(body.password && body.password.trim());

      if (emailChanged || passwordChanged) {
        if (!body.current_password) {
          throw apiError(
            400,
            'Current password is required to change email or password',
            'Kata sandi saat ini wajib diisi untuk mengubah email atau kata sandi'
          );
        }
        const { error: verifyErr } = await supabase.auth.signInWithPassword({
          email: currentEmail,
          password: body.current_password,
        });
        if (verifyErr) {
          throw apiError(
            401,
            'Current password is incorrect',
            'Kata sandi saat ini salah'
          );
        }

        const authUpdates = {};
        if (emailChanged) authUpdates.email = newEmail;
        if (passwordChanged) authUpdates.password = body.password;
        const { error: authUpdErr } = await supabase.auth.updateUser(authUpdates);
        if (authUpdErr) throw apiError(400, authUpdErr.message);
      }

      const { error: profErr } = await supabase
        .from('profiles')
        .update({
          username: newUsername,
          email: newEmail,
          photo_profile: body.photo ?? null,
        })
        .eq('id', user.id);
      if (profErr) {
        if (profErr.code === '23505') {
          throw apiError(
            400,
            'Username or email is already taken',
            'Username atau email sudah dipakai'
          );
        }
        throw apiError(400, profErr.message);
      }

      return {
        data: {
          message: 'Profile updated',
          user: {
            id: user.id,
            username: newUsername,
            email: newEmail,
            photo: body.photo ?? null,
          },
        },
      };
    }

    let m = path.match(/^\/tasks\/(\d+)$/);
    if (m) {
      const taskId = Number(m[1]);
      const updates = {};
      if (body.title !== undefined && body.title.trim())
        updates.title = body.title.trim();
      if (body.description !== undefined) updates.description = body.description;
      if (body.status !== undefined)
        updates.status = body.status.toLowerCase().trim();
      if (body.priority !== undefined)
        updates.priority = body.priority.toLowerCase().trim();
      if (body.tags !== undefined) updates.tags = body.tags;
      if (body.clear_due_date) updates.due_date = null;
      else if (body.due_date !== undefined)
        updates.due_date = body.due_date || null;
      if (body.clear_assignee) updates.assignee_id = null;
      else if (body.assignee_id !== undefined)
        updates.assignee_id = body.assignee_id || null;

      const { error } = await supabase
        .from('tasks')
        .update(updates)
        .eq('id', taskId);
      if (error) throw apiError(400, error.message);

      if (body.assignee_id && body.assignee_id !== user.id) {
        const myName = myProfile?.username || 'Someone';
        await supabase.from('notifications').insert({
          user_id: body.assignee_id,
          kind: 'assign',
          message: `${myName} assigned you TSK-${taskId}: ${body.title || ''}`,
          target_page: 'tasks',
        });
      }
      return { data: { message: 'Task updated' } };
    }

    m = path.match(/^\/subtasks\/(\d+)$/);
    if (m) {
      const updates = {};
      if (body.title !== undefined) updates.title = body.title;
      if (body.is_done !== undefined) updates.is_done = body.is_done;
      const { data, error } = await supabase
        .from('subtasks')
        .update(updates)
        .eq('id', Number(m[1]))
        .select('id, title, is_done')
        .single();
      if (error) throw apiError(400, error.message);
      return { data };
    }

    if (path === '/teams/accept') {
      const { error } = await supabase
        .from('team_members')
        .update({ status: 'accepted' })
        .eq('team_id', Number(body.teamId))
        .eq('user_id', user.id)
        .eq('status', 'pending');
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Joined team' } };
    }

    if (path === '/notifications/read-all') {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Notifications marked as read' } };
    }

    throw apiError(404, `Unknown PUT endpoint: ${path}`);
  },

  async delete(path) {
    const user = await requireUser();

    if (path === '/user') {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw apiError(400, error.message);
      await supabase.auth.signOut();
      return { data: { message: 'Account deleted' } };
    }

    let m = path.match(/^\/tasks\/(\d+)$/);
    if (m) {
      const { error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', Number(m[1]));
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Deleted' } };
    }

    m = path.match(/^\/subtasks\/(\d+)$/);
    if (m) {
      const { error } = await supabase
        .from('subtasks')
        .delete()
        .eq('id', Number(m[1]));
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Deleted' } };
    }

    m = path.match(/^\/comments\/(\d+)$/);
    if (m) {
      const { error } = await supabase
        .from('task_comments')
        .delete()
        .eq('id', Number(m[1]));
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Deleted' } };
    }

    m = path.match(/^\/teams\/invitations\/(\d+)$/);
    if (m) {
      const { error } = await supabase
        .from('team_members')
        .delete()
        .eq('team_id', Number(m[1]))
        .eq('user_id', user.id)
        .eq('status', 'pending');
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Invitation declined' } };
    }

    m = path.match(/^\/teams\/(\d+)\/leave$/);
    if (m) {
      const { error } = await supabase
        .from('team_members')
        .delete()
        .eq('team_id', Number(m[1]))
        .eq('user_id', user.id);
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Left team' } };
    }

    m = path.match(/^\/teams\/(\d+)\/kick\/([^/]+)$/);
    if (m) {
      const { error } = await supabase
        .from('team_members')
        .delete()
        .eq('team_id', Number(m[1]))
        .eq('user_id', m[2]);
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Member removed' } };
    }

    m = path.match(/^\/teams\/(\d+)$/);
    if (m) {
      const { error } = await supabase
        .from('teams')
        .delete()
        .eq('id', Number(m[1]));
      if (error) throw apiError(400, error.message);
      return { data: { message: 'Team disbanded' } };
    }

    throw apiError(404, `Unknown DELETE endpoint: ${path}`);
  },
};

// Base64url-safe JWT payload decoder (works with Supabase JWTs too: payload.sub = user UUID)
export function decodeJwt(token) {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded));
    return { ...parsed, id: parsed.id || parsed.sub };
  } catch {
    return null;
  }
}

export default api;
