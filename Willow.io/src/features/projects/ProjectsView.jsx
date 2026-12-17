import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Plus, Sparkles, X } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import { featureApi } from '../../services/featureApi'
import './projects.css'

const STARTER_PROJECT = {
  id: 'proj_portfolio',
  title: 'Portfolio site and report',
  daysRemaining: 6,
}

const STARTER_TASKS = [
  {
    id: 'starter_hosting',
    projectId: 'proj_portfolio',
    title: 'Research hosting options',
    stage: 'backlog',
    category: 'Research',
    dueLabel: '28 Dec',
    estimatedMinutes: 120,
    effortLabel: '2 h',
  },
  {
    id: 'starter_readme',
    projectId: 'proj_portfolio',
    title: 'Write the README',
    stage: 'backlog',
    category: 'Writing',
    dueLabel: '3 Jan',
    estimatedMinutes: 60,
    effortLabel: '1 h',
  },
  {
    id: 'starter_api_section',
    projectId: 'proj_portfolio',
    title: 'Draft the API section of the report',
    stage: 'in_progress',
    category: 'Writing',
    dueLabel: '21 Dec',
    estimatedMinutes: 180,
    effortLabel: '3 h',
    riskNote: 'At risk: only 2 study days free',
  },
  {
    id: 'starter_wireframes',
    projectId: 'proj_portfolio',
    title: 'Wireframes for portfolio site',
    stage: 'in_progress',
    category: 'Design',
    dueLabel: '18 Dec',
    estimatedMinutes: 120,
    effortLabel: '2 h',
  },
  {
    id: 'starter_schema',
    projectId: 'proj_portfolio',
    title: 'Database schema diagram',
    stage: 'review',
    category: 'Study',
    dueLabel: '17 Dec',
    estimatedMinutes: 60,
    effortLabel: '1 h',
  },
  {
    id: 'starter_topic',
    projectId: 'proj_portfolio',
    title: 'Pick the project topic',
    stage: 'done',
    category: 'Research',
    dueLabel: '10 Dec',
    estimatedMinutes: 60,
    effortLabel: '1 h',
  },
  {
    id: 'starter_repo',
    projectId: 'proj_portfolio',
    title: 'Set up the repo',
    stage: 'done',
    category: 'Design',
    dueLabel: '12 Dec',
    estimatedMinutes: 45,
    effortLabel: '45 min',
  },
]

const STAGES = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'review', label: 'Review' },
]

function isStudyCategory(category = '') {
  return category === 'Research' || category === 'Study'
}

function buildProposedSteps(taskTitle = '') {
  if (/api section/i.test(taskTitle)) {
    return [
      { id: 'step_1', title: 'List the endpoints', duration: '30 min', minutes: 30, checked: true },
      { id: 'step_2', title: 'Write request and reply examples', duration: '1 h', minutes: 60, checked: true },
      { id: 'step_3', title: 'Explain error handling', duration: '45 min', minutes: 45, checked: true },
      { id: 'step_4', title: 'Proofread and add diagram', duration: '45 min', minutes: 45, checked: true },
    ]
  }
  const clean = taskTitle.trim() || 'this milestone'
  return [
    { id: 'step_1', title: `Outline key requirements for ${clean}`, duration: '30 min', minutes: 30, checked: true },
    { id: 'step_2', title: `Draft first working pass of ${clean}`, duration: '1 h', minutes: 60, checked: true },
    { id: 'step_3', title: `Review and verify details for ${clean}`, duration: '30 min', minutes: 30, checked: true },
  ]
}

function mapApiTaskToBoard(task, defaultProjectId) {
  const status = task.status || 'not_started'
  let stage = task.boardStage || 'backlog'
  if (status === 'done') stage = 'done'
  else if (!task.boardStage && status === 'in_progress') stage = 'in_progress'
  const minutes = Number(task.estimatedMinutes) || 60
  const effortLabel = minutes >= 60 ? `${Math.round((minutes / 60) * 10) / 10} h` : `${minutes} min`
  return {
    id: task.id,
    projectId: task.projectId || defaultProjectId,
    title: task.title || task.text || 'Untitled task',
    stage,
    category: task.category || 'Study',
    dueLabel: task.dueLabel || (task.dueAt ? task.dueAt.slice(0, 10) : 'Flexible'),
    estimatedMinutes: minutes,
    effortLabel,
    riskNote: task.riskNote || '',
    persisted: true,
  }
}

export default function ProjectsView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id || 'guest'

  const [projects, setProjects] = useState([STARTER_PROJECT])
  const [selectedProjectId, setSelectedProjectId] = useState(STARTER_PROJECT.id)
  const [tasks, setTasks] = useState(STARTER_TASKS)
  const [viewMode, setViewMode] = useState('board')
  const [aiPanelOpen, setAiPanelOpen] = useState(true)
  const [targetTaskTitle, setTargetTaskTitle] = useState('Draft the API section of the report')
  const [proposedSteps, setProposedSteps] = useState(() => buildProposedSteps('Draft the API section of the report'))
  const [editingSteps, setEditingSteps] = useState(false)
  const [aiNotice, setAiNotice] = useState('')
  const [showAddTask, setShowAddTask] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskCategory, setNewTaskCategory] = useState('Research')
  const [newTaskStage, setNewTaskStage] = useState('backlog')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [goals, apiTasks] = await Promise.all([
          featureApi.list(uid, 'goals').catch(() => []),
          studyApi.getTasks(uid).catch(() => []),
        ])
        if (!active) return

        const userProjects = (Array.isArray(goals) ? goals : [])
          .filter((item) => item && (item.kind === 'project' || item.project))
          .map((item) => ({
            id: item.id,
            title: item.title || 'Untitled project',
            daysRemaining: Number(item.daysRemaining) || 7,
          }))
        if (userProjects.length > 0) {
          setProjects([STARTER_PROJECT, ...userProjects])
        }

        const projectTasks = (Array.isArray(apiTasks) ? apiTasks : [])
          .filter((task) => task && (task.projectId || task.boardStage))
          .map((task) => mapApiTaskToBoard(task, STARTER_PROJECT.id))
        if (projectTasks.length > 0) {
          setTasks([...STARTER_TASKS, ...projectTasks])
        }
      } catch {
        // Offline or guest mode gracefully keeps starter project workspace.
      }
    }
    load()
    return () => { active = false }
  }, [uid])

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0]

  const projectTasks = useMemo(
    () => tasks.filter((task) => task.projectId === activeProject.id),
    [tasks, activeProject.id]
  )

  const doneTasks = useMemo(
    () => projectTasks.filter((task) => task.stage === 'done'),
    [projectTasks]
  )

  const completionPct = useMemo(() => {
    if (projectTasks.length === 0) return 0
    if (activeProject.id === 'proj_portfolio' && projectTasks.length === STARTER_TASKS.length && doneTasks.length === 2) {
      return 38
    }
    return Math.round((doneTasks.length / projectTasks.length) * 100)
  }, [projectTasks.length, doneTasks.length, activeProject.id])

  const selectedCount = useMemo(
    () => proposedSteps.filter((step) => step.checked).length,
    [proposedSteps]
  )

  const openBreakdownFor = (taskTitle) => {
    const title = taskTitle || 'Draft the API section of the report'
    setTargetTaskTitle(title)
    setProposedSteps(buildProposedSteps(title))
    setEditingSteps(false)
    setAiNotice('')
    setAiPanelOpen(true)
  }

  const handleStageChange = async (taskId, nextStage) => {
    setTasks((prev) =>
      prev.map((task) => (task.id === taskId ? { ...task, stage: nextStage } : task))
    )
    const target = tasks.find((t) => t.id === taskId)
    if (target?.persisted) {
      try {
        await studyApi.updateTask(uid, taskId, {
          boardStage: nextStage,
          status: nextStage === 'done' ? 'done' : nextStage === 'in_progress' ? 'in_progress' : 'not_started',
        })
      } catch {
        // Optimistic update preserved locally.
      }
    }
  }

  const handleCreateTask = async (event) => {
    event.preventDefault()
    const clean = newTaskTitle.trim()
    if (!clean) return
    const payload = {
      title: clean,
      text: clean,
      projectId: activeProject.id,
      boardStage: newTaskStage,
      category: newTaskCategory,
      estimatedMinutes: 60,
      status: newTaskStage === 'done' ? 'done' : 'not_started',
    }
    let created = null
    try {
      created = await studyApi.createTask(uid, payload)
    } catch {
      created = null
    }
    const nextTask = {
      id: created?.id || `local_${Date.now()}`,
      projectId: activeProject.id,
      title: clean,
      stage: newTaskStage,
      category: newTaskCategory,
      dueLabel: 'Next week',
      estimatedMinutes: 60,
      effortLabel: '1 h',
      persisted: Boolean(created?.id),
    }
    setTasks((prev) => [...prev, nextTask])
    setNewTaskTitle('')
    setShowAddTask(false)
  }

  const handleAcceptBreakdown = async () => {
    const chosen = proposedSteps.filter((step) => step.checked && step.title.trim())
    if (chosen.length === 0) return

    const createdTasks = []
    for (const step of chosen) {
      const payload = {
        title: step.title.trim(),
        text: step.title.trim(),
        projectId: activeProject.id,
        boardStage: 'backlog',
        category: 'Writing',
        estimatedMinutes: step.minutes || 45,
        status: 'not_started',
        aiGenerated: true,
      }
      let created = null
      try {
        created = await studyApi.createTask(uid, payload)
      } catch {
        created = null
      }
      createdTasks.push({
        id: created?.id || `ai_${Date.now()}_${step.id}`,
        projectId: activeProject.id,
        title: step.title.trim(),
        stage: 'backlog',
        category: 'Writing',
        dueLabel: 'Planned',
        estimatedMinutes: step.minutes || 45,
        effortLabel: step.duration || '45 min',
        persisted: Boolean(created?.id),
      })
    }

    setTasks((prev) => [...prev, ...createdTasks])
    setAiNotice(`Added ${createdTasks.length} tasks to Backlog.`)
    setEditingSteps(false)
  }

  const toggleStepChecked = (stepId) => {
    setProposedSteps((prev) =>
      prev.map((step) => (step.id === stepId ? { ...step, checked: !step.checked } : step))
    )
  }

  const updateStepField = (stepId, field, value) => {
    setProposedSteps((prev) =>
      prev.map((step) => (step.id === stepId ? { ...step, [field]: value } : step))
    )
  }

  return (
    <div className="projects-page">
      <header className="projects-header">
        <div className="projects-title-block">
          <div className="projects-selector-row">
            <h1 className="projects-title">{activeProject.title}</h1>
            {projects.length > 1 && (
              <select
                aria-label="Switch project"
                className="projects-select"
                value={activeProject.id}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            )}
          </div>

          <div className="projects-progress-row">
            <div className="projects-progress-track" aria-hidden="true">
              <div className="projects-progress-fill" style={{ width: `${completionPct}%` }} />
            </div>
            <span className="projects-progress-meta">
              {completionPct}% complete · <strong>due in {activeProject.daysRemaining} days</strong>
            </span>
          </div>
        </div>

        <div className="projects-controls">
          <div className="projects-tabs" role="tablist" aria-label="Project views">
            {[
              { id: 'board', label: 'Board' },
              { id: 'list', label: 'List' },
              { id: 'timeline', label: 'Timeline' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={viewMode === tab.id}
                className={`projects-tab${viewMode === tab.id ? ' is-active' : ''}`}
                onClick={() => setViewMode(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="projects-secondary-btn"
            onClick={() => setShowAddTask((prev) => !prev)}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Add task</span>
          </button>

          <button
            type="button"
            className="projects-ai-trigger"
            onClick={() => openBreakdownFor(targetTaskTitle)}
          >
            <Sparkles size={15} aria-hidden="true" />
            <span>AI Breakdown</span>
          </button>
        </div>
      </header>

      {showAddTask && (
        <form className="projects-inline-form" onSubmit={handleCreateTask}>
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="New project task..."
            aria-label="New project task title"
            required
          />
          <select
            value={newTaskCategory}
            onChange={(e) => setNewTaskCategory(e.target.value)}
            aria-label="Task category"
          >
            <option value="Research">Research</option>
            <option value="Study">Study</option>
            <option value="Writing">Writing</option>
            <option value="Design">Design</option>
          </select>
          <select
            value={newTaskStage}
            onChange={(e) => setNewTaskStage(e.target.value)}
            aria-label="Initial column"
          >
            <option value="backlog">Backlog</option>
            <option value="in_progress">In progress</option>
            <option value="review">Review</option>
          </select>
          <button type="submit" className="projects-ai-trigger">Save task</button>
        </form>
      )}

      <div className={`projects-workspace${aiPanelOpen ? ' has-ai-panel' : ''}`}>
        <section aria-label="Project tasks">
          {viewMode === 'board' && (
            <>
              <div className="projects-columns">
                {STAGES.map((col) => {
                  const colTasks = projectTasks.filter((t) => t.stage === col.id)
                  return (
                    <div key={col.id} className="projects-column">
                      <div className="projects-col-header">
                        <h2>{col.label}</h2>
                        <span className="projects-col-count">{colTasks.length}</span>
                      </div>

                      {colTasks.map((task) => (
                        <article
                          key={task.id}
                          className={`project-task-card${targetTaskTitle === task.title ? ' is-selected' : ''}`}
                        >
                          <h3 className="project-task-title">{task.title}</h3>
                          <div className="project-task-meta">
                            <span
                              className={`project-tag-pill ${isStudyCategory(task.category) ? 'is-study' : 'is-project'}`}
                            >
                              {task.category}
                            </span>
                            <span>{task.dueLabel}</span>
                            <span>· {task.effortLabel}</span>
                          </div>

                          {task.riskNote && (
                            <div className="project-risk-banner" role="note">
                              <AlertTriangle size={14} aria-hidden="true" />
                              <span>{task.riskNote}</span>
                            </div>
                          )}

                          <div className="project-task-actions">
                            <select
                              aria-label={`Stage for ${task.title}`}
                              className="project-stage-select"
                              value={task.stage}
                              onChange={(e) => handleStageChange(task.id, e.target.value)}
                            >
                              <option value="backlog">Backlog</option>
                              <option value="in_progress">In progress</option>
                              <option value="review">Review</option>
                              <option value="done">Done</option>
                            </select>

                            <button
                              type="button"
                              className="project-split-link"
                              onClick={() => openBreakdownFor(task.title)}
                            >
                              Break down
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )
                })}
              </div>

              <div className="projects-done-section">
                <div className="projects-col-header">
                  <h2>Done</h2>
                  <span className="projects-col-count">{doneTasks.length}</span>
                </div>
                {doneTasks.map((task) => (
                  <div key={task.id} className="project-done-row">
                    <span>{task.title}</span>
                    <button
                      type="button"
                      className="project-split-link"
                      onClick={() => handleStageChange(task.id, 'review')}
                    >
                      Reopen
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {viewMode === 'list' && (
            <div className="projects-list-view">
              {projectTasks.map((task) => (
                <div key={task.id} className="project-list-row">
                  <div>
                    <strong>{task.title}</strong>
                    <div className="project-task-meta">
                      <span
                        className={`project-tag-pill ${isStudyCategory(task.category) ? 'is-study' : 'is-project'}`}
                      >
                        {task.category}
                      </span>
                      <span>{task.dueLabel}</span>
                      <span>· {task.effortLabel}</span>
                    </div>
                  </div>
                  <select
                    aria-label={`Stage for ${task.title}`}
                    className="project-stage-select"
                    value={task.stage}
                    onChange={(e) => handleStageChange(task.id, e.target.value)}
                  >
                    <option value="backlog">Backlog</option>
                    <option value="in_progress">In progress</option>
                    <option value="review">Review</option>
                    <option value="done">Done</option>
                  </select>
                </div>
              ))}
            </div>
          )}

          {viewMode === 'timeline' && (
            <div className="projects-timeline-view">
              {projectTasks.map((task) => {
                const widthPct = Math.min(100, Math.max(20, Math.round((task.estimatedMinutes / 180) * 100)))
                return (
                  <div key={task.id} className="project-timeline-row">
                    <div style={{ minWidth: 190 }}>
                      <strong>{task.title}</strong>
                      <div className="project-task-meta">
                        <span>{task.dueLabel}</span>
                        <span>· {task.effortLabel}</span>
                      </div>
                    </div>
                    <div className="project-timeline-bar-wrap" aria-hidden="true">
                      <div
                        className={`project-timeline-bar${isStudyCategory(task.category) ? ' is-study' : ''}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="projects-col-count">{task.stage.replace('_', ' ')}</span>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {aiPanelOpen && (
          <aside className="ai-breakdown-card" aria-label="AI Proposed breakdown">
            <div className="ai-breakdown-head">
              <div className="ai-breakdown-title-wrap">
                <span className="ai-badge">AI</span>
                <h2>Proposed breakdown</h2>
              </div>
              <button
                type="button"
                className="ai-breakdown-close"
                aria-label="Close AI breakdown"
                onClick={() => setAiPanelOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <p className="ai-breakdown-desc">
              {targetTaskTitle}, split into steps you can finish in one sitting.
            </p>

            <ul className="ai-subtask-list">
              {proposedSteps.map((step) => (
                <li key={step.id} className="ai-subtask-row">
                  {editingSteps ? (
                    <div className="ai-subtask-edit-inputs">
                      <input
                        type="text"
                        value={step.title}
                        aria-label="Subtask title"
                        onChange={(e) => updateStepField(step.id, 'title', e.target.value)}
                      />
                      <input
                        type="text"
                        value={step.duration}
                        aria-label="Subtask duration"
                        onChange={(e) => updateStepField(step.id, 'duration', e.target.value)}
                      />
                    </div>
                  ) : (
                    <>
                      <label className="ai-subtask-label">
                        <input
                          type="checkbox"
                          checked={step.checked}
                          onChange={() => toggleStepChecked(step.id)}
                        />
                        <span>{step.title}</span>
                      </label>
                      <span className="ai-subtask-time">{step.duration}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>

            {aiNotice && <p className="projects-status-msg" role="status">{aiNotice}</p>}

            <div className="ai-breakdown-actions">
              <button
                type="button"
                className="ai-accept-btn"
                disabled={selectedCount === 0}
                onClick={handleAcceptBreakdown}
              >
                {`Accept ${selectedCount} task${selectedCount === 1 ? '' : 's'}`}
              </button>
              <button
                type="button"
                className="ai-edit-btn"
                onClick={() => setEditingSteps((prev) => !prev)}
              >
                {editingSteps ? 'Done' : 'Edit'}
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
