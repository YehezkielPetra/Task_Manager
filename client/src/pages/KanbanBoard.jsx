import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Swal from 'sweetalert2';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Calendar,
  CheckSquare,
  MessageSquare,
  User as UserIcon,
  GripVertical,
  ArrowUpDown,
  Tag,
} from 'lucide-react';
import api, { decodeJwt } from '../utils/api';
import { useLanguage } from '../utils/i18n';
import TaskDetailDrawer from '../components/TaskDetailDrawer';
import RubberSegment from '../components/RubberSegment';

const PRESET_TAGS = ['Bug', 'Feature', 'Design', 'Docs', 'Urgent'];
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

const KanbanBoard = ({ token, user }) => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState([]);
  const [teams, setTeams] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all'); // all | personal | team | assigned
  const [sortBy, setSortBy] = useState('newest'); // newest | priority | due_date
  const [customTagInput, setCustomTagInput] = useState('');

  // Drag-and-drop state
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    tags: [],
    due_date: '',
    team_id: '',
    assignee_id: '',
  });

  // Detail drawer state
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const searchInputRef = useRef(null);

  const currentUserId = useMemo(() => {
    if (user?.id) return user.id;
    return decodeJwt(token)?.id ?? null;
  }, [token, user]);

  const fetchTasks = useCallback(async () => {
    try {
      const res = await api.get('/tasks', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setTasks(res.data);
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    }
  }, [token]);

  const fetchTeams = useCallback(async () => {
    try {
      const res = await api.get('/teams/my-teams', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setTeams(res.data || []);
    } catch (err) {
      console.error('Failed to fetch teams:', err);
    }
  }, [token]);

  useEffect(() => {
    fetchTasks();
    fetchTeams();
  }, [fetchTasks, fetchTeams]);

  // Keyboard shortcuts: N = New task, / = Focus search, Esc = Close modal/drawer
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === 'Escape') {
        if (modalMode) {
          setModalMode(null);
          setEditingTask(null);
        } else if (selectedTaskId) {
          setSelectedTaskId(null);
        }
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        openCreateModal();
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalMode, selectedTaskId]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tasks.filter((task) => {
      if (scopeFilter === 'personal' && task.team_id !== null) return false;
      if (scopeFilter === 'team' && task.team_id === null) return false;
      if (scopeFilter === 'assigned' && task.assignee_id !== currentUserId)
        return false;
      if (!q) return true;
      return (
        (task.title || '').toLowerCase().includes(q) ||
        (task.description || '').toLowerCase().includes(q) ||
        (task.assignee_name || '').toLowerCase().includes(q) ||
        (task.tags || []).some((tg) => tg.toLowerCase().includes(q)) ||
        `tsk-${task.id}`.includes(q)
      );
    });

    if (sortBy === 'priority') {
      return [...list].sort(
        (a, b) =>
          (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1)
      );
    }
    if (sortBy === 'due_date') {
      return [...list].sort((a, b) => {
        if (!a.due_date && !b.due_date) return 0;
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return a.due_date.localeCompare(b.due_date);
      });
    }
    return list;
  }, [tasks, searchQuery, scopeFilter, sortBy, currentUserId]);

  const selectedTask = useMemo(
    () => tasks.find((x) => x.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const activeTeamMembers = useMemo(() => {
    const tid = form.team_id ? Number(form.team_id) : null;
    if (!tid) return [];
    const found = teams.find((tm) => tm.teamInfo.team_id === tid);
    return found ? found.members : [];
  }, [teams, form.team_id]);

  const showToast = (icon, title) => {
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon,
      title,
      showConfirmButton: false,
      timer: 1200,
    });
  };

  const updateApiStatus = async (id, status) => {
    // Optimistic update for snappy drag-and-drop
    setTasks((prev) =>
      prev.map((task) => (task.id === id ? { ...task, status } : task))
    );
    try {
      await api.put(
        `/tasks/${id}`,
        { status },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      fetchTasks();
      const label =
        status === 'todo'
          ? t.board.colTodo
          : status === 'in progress'
          ? t.board.colInProgress
          : t.board.colDone;
      showToast('success', `${t.board.statusToast} ${label}`);
    } catch {
      fetchTasks();
      Swal.fire({ icon: 'error', title: t.board.updateError });
    }
  };

  const nextStatus = (id, currentStatus) => {
    const order = ['todo', 'in progress', 'done'];
    const idx = order.indexOf(currentStatus.toLowerCase().trim());
    if (idx === -1 || idx === 2) return;
    updateApiStatus(id, order[idx + 1]);
  };

  const prevStatus = (id, currentStatus) => {
    const order = ['todo', 'in progress', 'done'];
    const idx = order.indexOf(currentStatus.toLowerCase().trim());
    if (idx <= 0) return;
    updateApiStatus(id, order[idx - 1]);
  };

  const openCreateModal = () => {
    setEditingTask(null);
    setCustomTagInput('');
    setForm({
      title: '',
      description: '',
      priority: 'medium',
      tags: [],
      due_date: '',
      team_id: '',
      assignee_id: '',
    });
    setModalMode('create');
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setCustomTagInput('');
    setForm({
      title: task.title || '',
      description: task.description || '',
      priority: task.priority || 'medium',
      tags: task.tags || [],
      due_date: task.due_date || '',
      team_id: task.team_id ? String(task.team_id) : '',
      assignee_id: task.assignee_id ? String(task.assignee_id) : '',
    });
    setModalMode('edit');
  };

  const toggleTag = (tag) => {
    setForm((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter((x) => x !== tag)
        : [...prev.tags, tag].slice(0, 6),
    }));
  };

  const handleAddCustomTag = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const val = customTagInput.trim().slice(0, 24);
    if (!val) return;
    if (!form.tags.includes(val)) {
      setForm((prev) => ({ ...prev, tags: [...prev.tags, val].slice(0, 6) }));
    }
    setCustomTagInput('');
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingTask(null);
  };

  const handleModalSubmit = async (e) => {
    e.preventDefault();
    try {
      if (modalMode === 'edit' && editingTask) {
        await api.put(
          `/tasks/${editingTask.id}`,
          {
            title: form.title,
            description: form.description,
            priority: form.priority,
            tags: form.tags,
            due_date: form.due_date || null,
            clear_due_date: !form.due_date,
            assignee_id: form.assignee_id ? Number(form.assignee_id) : null,
            clear_assignee: !form.assignee_id,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        closeModal();
        fetchTasks();
        showToast('success', t.board.updatedToast);
      } else {
        await api.post(
          '/tasks',
          {
            title: form.title,
            description: form.description,
            status: 'todo',
            priority: form.priority,
            tags: form.tags,
            due_date: form.due_date || null,
            team_id: form.team_id ? Number(form.team_id) : null,
            assignee_id:
              form.team_id && form.assignee_id ? Number(form.assignee_id) : null,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        closeModal();
        fetchTasks();
        showToast('success', t.board.createdToast);
      }
    } catch {
      Swal.fire({
        icon: 'error',
        title: modalMode === 'edit' ? t.board.updateError : t.board.createError,
      });
    }
  };

  const deleteTask = (id) => {
    Swal.fire({
      title: t.board.deleteConfirmTitle,
      text: t.board.deleteConfirmText,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: t.board.deleteConfirmBtn,
      cancelButtonText: t.board.cancel,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#525252',
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await api.delete(`/tasks/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (selectedTaskId === id) setSelectedTaskId(null);
          fetchTasks();
          showToast('success', t.board.deletedToast);
        } catch {
          Swal.fire({ icon: 'error', title: t.board.deleteError });
        }
      }
    });
  };

  // HTML5 Drag-and-Drop handlers
  const handleDragStart = (e, taskId) => {
    setDraggingId(taskId);
    e.dataTransfer.setData('text/plain', String(taskId));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, colStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCol !== colStatus) setDragOverCol(colStatus);
  };

  const handleDrop = (e, colStatus) => {
    e.preventDefault();
    const droppedId = Number(e.dataTransfer.getData('text/plain') || draggingId);
    setDraggingId(null);
    setDragOverCol(null);
    const task = tasks.find((x) => x.id === droppedId);
    if (!task) return;
    if (task.status.toLowerCase().trim() !== colStatus) {
      updateApiStatus(droppedId, colStatus);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const priorityMeta = (p) => {
    if (p === 'high') {
      return {
        label: t.board.priorityHigh,
        cls: 'text-[#dc2626] dark:text-[#e5484d] bg-[#dc2626]/[0.08]',
      };
    }
    if (p === 'low') {
      return {
        label: t.board.priorityLow,
        cls: 'text-[#525252] dark:text-[#a1a1a6] bg-[#f4f4f5] dark:bg-[#232325]',
      };
    }
    return {
      label: t.board.priorityMedium,
      cls: 'text-[#d97706] dark:text-[#f59e0b] bg-[#d97706]/[0.08]',
    };
  };

  const columns = [
    {
      title: t.board.colTodo,
      status: 'todo',
      dot: 'bg-[#a1a1aa] dark:bg-[#71717a]',
    },
    {
      title: t.board.colInProgress,
      status: 'in progress',
      dot: 'bg-[#d97706] dark:bg-[#f59e0b]',
    },
    {
      title: t.board.colDone,
      status: 'done',
      dot: 'bg-[#16a34a] dark:bg-[#4cc38a]',
    },
  ];

  return (
    <div className="space-y-6 page-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#171717] dark:text-[#ededed]">
            {t.board.title}
          </h1>
          <p className="text-[14px] text-[#525252] dark:text-[#a1a1a6] mt-1">
            {t.board.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="h-9 px-4 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 active:scale-[0.98] shrink-0"
        >
          <Plus size={16} strokeWidth={1.5} />
          <span>{t.board.newTask}</span>
          <kbd className="hidden sm:inline-block ml-1 px-1.5 py-0.5 text-[10px] font-mono rounded-[4px] bg-white/15">
            N
          </kbd>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            size={15}
            strokeWidth={1.5}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737373] dark:text-[#85858b] pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.board.searchPlaceholder}
            className="w-full h-9 pl-9 pr-9 rounded-[8px] bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] text-[13px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
          />
          <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono rounded-[4px] bg-[#f4f4f5] dark:bg-[#232325] text-[#737373] dark:text-[#85858b] border border-black/[0.06] dark:border-white/[0.06] pointer-events-none">
            /
          </kbd>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Sort Dropdown */}
          <div className="relative inline-flex items-center">
            <ArrowUpDown
              size={13}
              strokeWidth={1.5}
              className="absolute left-2.5 text-[#737373] dark:text-[#85858b] pointer-events-none"
            />
            <select
              aria-label={t.board.sortAria}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-8 pl-7 pr-3 rounded-[8px] bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] text-[12px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb]"
            >
              <option value="newest">{t.board.sortNewest}</option>
              <option value="priority">{t.board.sortPriority}</option>
              <option value="due_date">{t.board.sortDueDate}</option>
            </select>
          </div>

          <div className="overflow-x-auto max-w-full">
            <RubberSegment
              aria-label={t.board.filterAria}
              items={[
                { value: 'all', label: t.board.filterAll },
                { value: 'personal', label: t.board.filterPersonal },
                { value: 'team', label: t.board.filterTeam },
                { value: 'assigned', label: t.board.filterAssigned },
              ]}
              value={scopeFilter}
              onChange={(val) => setScopeFilter(val)}
              size="sm"
              radius={9}
              inset={3}
              equalSlots={false}
            />
          </div>
        </div>
      </div>

      {/* Responsive 3-Column Kanban Grid with Drag & Drop */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
        {columns.map((col) => {
          const colTasks = filteredTasks.filter(
            (task) => task.status.toLowerCase().trim() === col.status
          );
          const isDropTarget = dragOverCol === col.status;

          return (
            <section
              key={col.status}
              onDragOver={(e) => handleDragOver(e, col.status)}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => handleDrop(e, col.status)}
              className={`bg-[#f4f4f5]/70 dark:bg-[#0f0f10]/80 border rounded-[14px] p-3.5 min-w-0 transition-colors duration-150 ${
                isDropTarget
                  ? 'border-[#2563eb] bg-[#2563eb]/[0.04]'
                  : 'border-black/[0.06] dark:border-white/[0.06]'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-1.5 mb-3">
                <div className="flex items-center gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full ${col.dot}`} />
                  <h2 className="text-[13px] font-medium text-[#171717] dark:text-[#ededed]">
                    {col.title}
                  </h2>
                </div>
                <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
                  {colTasks.length}
                </span>
              </div>

              {/* Cards */}
              <div className="space-y-3 min-h-[120px]">
                {colTasks.length === 0 ? (
                  <div className="py-8 px-4 text-center text-[12px] text-[#737373] dark:text-[#85858b] border border-dashed border-black/[0.08] dark:border-white/[0.08] rounded-[10px]">
                    {t.board.emptyColumn}
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const pMeta = priorityMeta(task.priority);
                    const isOverdue =
                      task.due_date &&
                      task.due_date < todayIso &&
                      col.status !== 'done';

                    return (
                      <article
                        key={task.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverCol(null);
                        }}
                        className={`bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] rounded-[10px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none group transition-opacity duration-150 ${
                          draggingId === task.id ? 'opacity-50' : 'opacity-100'
                        }`}
                      >
                        {/* Top Meta Row */}
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <GripVertical
                              size={13}
                              strokeWidth={1.5}
                              className="text-[#737373]/60 dark:text-[#85858b]/60 cursor-grab shrink-0"
                            />
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${col.dot}`}
                            />
                            <span className="font-mono text-[12px] text-[#737373] dark:text-[#85858b] tabular-nums">
                              TSK-{task.id}
                            </span>
                            <span
                              className={`text-[11px] px-1.5 py-0.5 rounded-[4px] font-medium ${pMeta.cls}`}
                            >
                              {pMeta.label}
                            </span>
                            {task.team_id && (
                              <span className="text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#f4f4f5] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6] truncate max-w-[100px]">
                                {task.team_name || t.board.teamBadge}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditModal(task)}
                              aria-label={t.board.editTask}
                              title={t.board.editTask}
                              className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] hover:text-[#171717] dark:hover:text-[#ededed] transition-colors duration-150"
                            >
                              <Pencil size={14} strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              aria-label={t.board.deleteTask}
                              title={t.board.deleteTask}
                              className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:bg-[#dc2626]/[0.08] hover:text-[#dc2626] dark:hover:text-[#e5484d] transition-colors duration-150"
                            >
                              <Trash2 size={14} strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>

                        {/* Clickable Body -> Opens Detail Drawer */}
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="w-full text-left focus:outline-none group/body"
                        >
                          <h3 className="text-[15px] font-medium text-[#171717] dark:text-[#ededed] group-hover/body:text-[#2563eb] dark:group-hover/body:text-[#3b82f6] leading-snug mb-1 transition-colors duration-150">
                            {task.title}
                          </h3>
                          <p className="text-[13px] text-[#525252] dark:text-[#a1a1a6] line-clamp-2 mb-3">
                            {task.description || t.board.noDescription}
                          </p>
                        </button>

                        {/* Custom Tags */}
                        {task.tags && task.tags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mb-3">
                            {task.tags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#2563eb]/[0.08] text-[#2563eb] dark:text-[#3b82f6]"
                              >
                                <Tag size={10} strokeWidth={1.5} />
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Metadata strip: Due date, Assignee, Subtasks, Comments */}
                        {(task.due_date ||
                          task.assignee_name ||
                          task.subtasks_total > 0 ||
                          task.comments_count > 0) && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-3 text-[11px] font-mono tabular-nums text-[#737373] dark:text-[#85858b]">
                            {task.due_date && (
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  isOverdue
                                    ? 'text-[#dc2626] dark:text-[#e5484d] font-medium'
                                    : ''
                                }`}
                              >
                                <Calendar size={12} strokeWidth={1.5} />
                                {task.due_date}
                              </span>
                            )}
                            {task.assignee_name && (
                              <span className="inline-flex items-center gap-1 font-sans">
                                <UserIcon size={12} strokeWidth={1.5} />
                                {task.assignee_name}
                              </span>
                            )}
                            {task.subtasks_total > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <CheckSquare size={12} strokeWidth={1.5} />
                                {task.subtasks_done}/{task.subtasks_total}
                              </span>
                            )}
                            {task.comments_count > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare size={12} strokeWidth={1.5} />
                                {task.comments_count}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Phase Controls */}
                        <div className="flex items-center gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.06]">
                          {col.status !== 'todo' && (
                            <button
                              type="button"
                              onClick={() => prevStatus(task.id, task.status)}
                              className="h-8 px-3 rounded-[6px] bg-[#f4f4f5] dark:bg-[#232325] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-[#525252] dark:text-[#a1a1a6] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150"
                            >
                              <ArrowLeft size={13} strokeWidth={1.5} />
                              <span>{t.board.back}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => nextStatus(task.id, task.status)}
                            disabled={col.status === 'done'}
                            className={`flex-1 h-8 px-3 rounded-[6px] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                              col.status === 'done'
                                ? 'bg-[#16a34a]/[0.08] dark:bg-[#4cc38a]/[0.12] text-[#16a34a] dark:text-[#4cc38a] cursor-default'
                                : 'bg-[#171717] dark:bg-[#ededed] hover:bg-[#2e2e2e] dark:hover:bg-white text-white dark:text-[#171717] active:scale-[0.98]'
                            }`}
                          >
                            {col.status === 'done' ? (
                              <>
                                <Check size={13} strokeWidth={1.75} />
                                <span>{t.board.completed}</span>
                              </>
                            ) : (
                              <>
                                <span>{t.board.nextPhase}</span>
                                <ArrowRight size={13} strokeWidth={1.5} />
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Quiet keyboard shortcuts footer hint */}
      <p className="hidden sm:block text-[12px] text-[#737373] dark:text-[#85858b] font-mono">
        {t.board.shortcutsHint}
      </p>

      {/* Create / Edit Task Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white dark:bg-[#19191b] border border-black/[0.08] dark:border-white/[0.08] w-full max-w-md rounded-[14px] p-6 shadow-[0_12px_32px_rgba(0,0,0,0.16)] dark:shadow-none max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-[18px] font-medium text-[#171717] dark:text-[#ededed]">
                {modalMode === 'edit'
                  ? t.board.modalEditTitle
                  : t.board.modalNewTitle}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label={t.board.cancel}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#737373] dark:text-[#85858b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] transition-colors duration-150"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                  {t.board.taskTitleLabel}
                </label>
                <input
                  type="text"
                  placeholder={t.board.taskTitlePlaceholder}
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                  {t.board.taskDescLabel}
                </label>
                <textarea
                  placeholder={t.board.taskDescPlaceholder}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full h-24 p-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 transition-colors duration-150 resize-none"
                />
              </div>

              {/* Priority & Due Date */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                    {t.board.priorityLabel}
                  </label>
                  <RubberSegment
                    aria-label={t.board.priorityLabel}
                    items={[
                      { value: 'low', label: t.board.priorityLow },
                      { value: 'medium', label: t.board.priorityMedium },
                      { value: 'high', label: t.board.priorityHigh },
                    ]}
                    value={form.priority}
                    onChange={(val) => setForm({ ...form, priority: val })}
                    size="md"
                    radius={10}
                    inset={3}
                    equalSlots
                    className="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                    {t.board.dueDateLabel}
                  </label>
                  <input
                    type="date"
                    value={form.due_date}
                    onChange={(e) =>
                      setForm({ ...form, due_date: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
              </div>

              {/* Labels / Tags */}
              <div className="space-y-2">
                <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                  {t.board.tagsLabel}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...PRESET_TAGS, ...form.tags])).map(
                    (tag) => {
                      const active = form.tags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`h-7 px-2.5 rounded-[6px] text-[12px] border transition-colors duration-150 ${
                            active
                              ? 'bg-[#2563eb] text-white border-[#2563eb]'
                              : 'bg-[#fafafa] dark:bg-[#232325] text-[#525252] dark:text-[#a1a1a6] border-black/[0.1] dark:border-white/[0.1] hover:border-[#2563eb]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    }
                  )}
                </div>
                <input
                  type="text"
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={handleAddCustomTag}
                  placeholder={t.board.tagsPlaceholder}
                  className="w-full h-9 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[13px] text-[#171717] dark:text-[#ededed] placeholder:text-[#737373] dark:placeholder:text-[#85858b] focus:outline-none focus:border-[#2563eb]"
                />
              </div>

              {/* Workspace selector (on create) */}
              {modalMode === 'create' && teams.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                    {t.board.workspaceLabel}
                  </label>
                  <select
                    value={form.team_id}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        team_id: e.target.value,
                        assignee_id: '',
                      })
                    }
                    className="w-full h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb]"
                  >
                    <option value="">{t.board.personalBadge}</option>
                    {teams.map((tm) => (
                      <option
                        key={tm.teamInfo.team_id}
                        value={tm.teamInfo.team_id}
                      >
                        {tm.teamInfo.team_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Assignee selector (when team is selected) */}
              {form.team_id && activeTeamMembers.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                    {t.board.assigneeLabel}
                  </label>
                  <select
                    value={form.assignee_id}
                    onChange={(e) =>
                      setForm({ ...form, assignee_id: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#232325] border border-black/[0.1] dark:border-white/[0.1] text-[14px] text-[#171717] dark:text-[#ededed] focus:outline-none focus:border-[#2563eb]"
                  >
                    <option value="">{t.board.unassigned}</option>
                    {activeTeamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.username}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="h-9 px-4 rounded-[8px] bg-[#f4f4f5] dark:bg-[#232325] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-[#525252] dark:text-[#a1a1a6] text-[13px] font-medium transition-colors duration-150"
                >
                  {t.board.cancel}
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-medium transition-colors duration-150 active:scale-[0.98]"
                >
                  {modalMode === 'edit' ? t.board.save : t.board.create}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slide-Over Task Detail Drawer (Checklist + Comments) */}
      <TaskDetailDrawer
        task={selectedTask}
        token={token}
        currentUserId={currentUserId}
        onClose={() => setSelectedTaskId(null)}
        onMutate={fetchTasks}
      />
    </div>
  );
};

export default KanbanBoard;
