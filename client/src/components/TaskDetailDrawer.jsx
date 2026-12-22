import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  CheckSquare,
  Square,
  Trash2,
  MessageSquare,
  Calendar,
  User as UserIcon,
  Plus,
  Send,
  Tag,
} from 'lucide-react';
import api from '../utils/api';
import { useLanguage } from '../utils/i18n';

const TaskDetailDrawer = ({ task, token, currentUserId, onClose, onMutate }) => {
  const { lang, t } = useLanguage();
  const [subtasks, setSubtasks] = useState([]);
  const [comments, setComments] = useState([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);

  const loadDetails = useCallback(async () => {
    if (!task) return;
    try {
      setLoading(true);
      const headers = { Authorization: `Bearer ${token}` };
      const [stRes, cmRes] = await Promise.all([
        api.get(`/tasks/${task.id}/subtasks`, { headers }),
        api.get(`/tasks/${task.id}/comments`, { headers }),
      ]);
      setSubtasks(stRes.data);
      setComments(cmRes.data);
    } catch (err) {
      console.error('Failed to load task details:', err);
    } finally {
      setLoading(false);
    }
  }, [task, token]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  useEffect(() => {
    if (!task) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, onClose]);

  if (!task) return null;

  const headers = { Authorization: `Bearer ${token}` };

  const handleAddSubtask = async (e) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    try {
      const res = await api.post(
        `/tasks/${task.id}/subtasks`,
        { title: newSubtask.trim() },
        { headers }
      );
      setSubtasks((prev) => [...prev, res.data]);
      setNewSubtask('');
      onMutate();
    } catch (err) {
      console.error('Failed to add subtask:', err);
    }
  };

  const handleToggleSubtask = async (st) => {
    try {
      const res = await api.put(
        `/subtasks/${st.id}`,
        { is_done: !st.is_done },
        { headers }
      );
      setSubtasks((prev) => prev.map((x) => (x.id === st.id ? res.data : x)));
      onMutate();
    } catch (err) {
      console.error('Failed to toggle subtask:', err);
    }
  };

  const handleDeleteSubtask = async (id) => {
    try {
      await api.delete(`/subtasks/${id}`, { headers });
      setSubtasks((prev) => prev.filter((x) => x.id !== id));
      onMutate();
    } catch (err) {
      console.error('Failed to delete subtask:', err);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      const res = await api.post(
        `/tasks/${task.id}/comments`,
        { body: newComment.trim() },
        { headers }
      );
      setComments((prev) => [...prev, res.data]);
      setNewComment('');
      onMutate();
    } catch (err) {
      console.error('Failed to post comment:', err);
    }
  };

  const handleDeleteComment = async (id) => {
    try {
      await api.delete(`/comments/${id}`, { headers });
      setComments((prev) => prev.filter((x) => x.id !== id));
      onMutate();
    } catch (err) {
      console.error('Failed to delete comment:', err);
    }
  };

  const priorityLabel =
    task.priority === 'high'
      ? t.board.priorityHigh
      : task.priority === 'low'
      ? t.board.priorityLow
      : t.board.priorityMedium;

  const priorityCls =
    task.priority === 'high'
      ? 'text-[#dc2626] dark:text-[#e5484d] bg-[#dc2626]/[0.08]'
      : task.priority === 'low'
      ? 'text-[#525252] dark:text-[#a1a1a6] bg-[#f4f4f5] dark:bg-[#232325]'
      : 'text-[#d97706] dark:text-[#f59e0b] bg-[#d97706]/[0.08]';

  const doneCount = subtasks.filter((s) => s.is_done).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="fixed inset-0" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-[#19191b] border-l border-black/[0.08] dark:border-white/[0.08] flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-black/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
              TSK-{task.id}
            </span>
            <span className={`text-[11px] px-2 py-0.5 rounded-[4px] font-medium ${priorityCls}`}>
              {priorityLabel}
            </span>
            {task.team_name && (
              <span className="text-[11px] px-2 py-0.5 rounded-[4px] bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6] truncate">
                {task.team_name}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.board.cancel}
            className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] transition-colors duration-150"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Title & Meta */}
          <div>
            <h2 className="text-[20px] font-medium text-[#171717] dark:text-[#ededed] leading-snug">
              {task.title}
            </h2>
            <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-2 whitespace-pre-wrap">
              {task.description || t.board.noDescription}
            </p>

            {task.tags && task.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-3">
                {task.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-[4px] bg-[#2563eb]/[0.08] text-[#2563eb] dark:text-[#3b82f6]"
                  >
                    <Tag size={10} strokeWidth={1.5} />
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 mt-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.06] text-[12px] text-[#525252] dark:text-[#a1a1a6]">
              {task.due_date && (
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Calendar size={14} strokeWidth={1.5} className="text-[#737373] dark:text-[#85858b]" />
                  {task.due_date}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <UserIcon size={14} strokeWidth={1.5} className="text-[#737373] dark:text-[#85858b]" />
                {task.assignee_name || t.board.unassigned}
              </span>
            </div>
          </div>

          {/* Checklist / Subtasks */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-medium text-[#171717] dark:text-[#ededed] inline-flex items-center gap-2">
                <CheckSquare size={15} strokeWidth={1.5} className="text-[#737373] dark:text-[#85858b]" />
                <span>{t.board.subtasksTitle}</span>
              </h3>
              <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
                {doneCount}/{subtasks.length}
              </span>
            </div>

            {subtasks.length > 0 && (
              <div className="h-1.5 w-full rounded-full bg-[#f4f4f5] dark:bg-[#232325] overflow-hidden">
                <div
                  style={{ width: `${(doneCount / subtasks.length) * 100}%` }}
                  className="h-full bg-[#16a34a] dark:bg-[#4cc38a] transition-[width] duration-200"
                />
              </div>
            )}

            <div className="space-y-1.5">
              {loading ? (
                <p className="text-[12px] text-[#737373] dark:text-[#85858b]">{t.common.loading}</p>
              ) : subtasks.length === 0 ? (
                <p className="text-[13px] text-[#737373] dark:text-[#85858b]">
                  {t.board.noSubtasks}
                </p>
              ) : (
                subtasks.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-[8px] hover:bg-[#fafafa] dark:hover:bg-[#232325]/60 group"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSubtask(st)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                    >
                      {st.is_done ? (
                        <CheckSquare size={16} strokeWidth={1.5} className="text-[#16a34a] dark:text-[#4cc38a] shrink-0" />
                      ) : (
                        <Square size={16} strokeWidth={1.5} className="text-[#737373] dark:text-[#85858b] shrink-0" />
                      )}
                      <span
                        className={`text-[13px] truncate ${
                          st.is_done
                            ? 'line-through text-[#737373] dark:text-[#85858b]'
                            : 'text-[#171717] dark:text-[#ededed]'
                        }`}
                      >
                        {st.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSubtask(st.id)}
                      aria-label={t.board.deleteTask}
                      className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#737373] hover:text-[#dc2626] dark:hover:text-[#e5484d] transition-colors duration-150 shrink-0"
                    >
                      <Trash2 size={13} strokeWidth={1.5} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddSubtask} className="flex gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder={t.board.addSubtaskPlaceholder}
                className="flex-1 h-9 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[13px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb]"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-[8px] bg-[#f4f4f5] dark:bg-[#232325] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-[#171717] dark:text-[#ededed] text-[13px] font-medium inline-flex items-center gap-1 transition-colors duration-150"
              >
                <Plus size={14} strokeWidth={1.5} />
                <span>{t.board.addBtn}</span>
              </button>
            </form>
          </section>

          {/* Comments */}
          <section className="space-y-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.06]">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-medium text-[#171717] dark:text-[#ededed] inline-flex items-center gap-2">
                <MessageSquare size={15} strokeWidth={1.5} className="text-[#737373] dark:text-[#85858b]" />
                <span>{t.board.commentsTitle}</span>
              </h3>
              <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
                {comments.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {!loading && comments.length === 0 ? (
                <p className="text-[13px] text-[#737373] dark:text-[#85858b]">
                  {t.board.noComments}
                </p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-[10px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.06] dark:border-white/[0.06] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#171717] dark:text-[#ededed]">
                        {c.username}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-[#737373] dark:text-[#85858b] tabular-nums">
                          {c.created_at
                            ? new Date(c.created_at).toLocaleDateString(
                                lang === 'id' ? 'id-ID' : 'en-US',
                                { day: 'numeric', month: 'short' }
                              )
                            : ''}
                        </span>
                        {c.user_id === currentUserId && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            aria-label={t.board.deleteTask}
                            className="text-[#737373] hover:text-[#dc2626] dark:hover:text-[#e5484d]"
                          >
                            <Trash2 size={12} strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[13px] text-[#525252] dark:text-[#a1a1a6] whitespace-pre-wrap">
                      {c.body}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={t.board.addCommentPlaceholder}
                className="flex-1 h-9 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[13px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb]"
              />
              <button
                type="submit"
                className="h-9 px-3.5 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
              >
                <Send size={13} strokeWidth={1.5} />
                <span>{t.board.postBtn}</span>
              </button>
            </form>
          </section>
        </div>
      </aside>
    </div>
  );
};

export default TaskDetailDrawer;
