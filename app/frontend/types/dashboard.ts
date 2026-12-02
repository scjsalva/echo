export type AgentStatus = 'busy' | 'idle' | 'blocked' | 'running'

/** A Monitor watch, a self-paced /loop (ScheduleWakeup) or a cron job running inside a session. */
export interface AgentLoop {
  id: string
  kind: 'monitor' | 'wakeup' | 'cron'
  description: string
  startedAt: string
  events: number
  lastEventAt: string | null
  nextRunAt?: string | null
  expiresAt?: string | null
  every?: number
  cron?: string
  /** Tokens the host session has used since the loop started, to the hour. */
  sessionTokensSinceStart?: number | null
}

export interface Subagent {
  type: string
  name?: string
  status: 'running' | 'done'
  result: string
  active: string
}

export interface Agent {
  id: string
  /** The name given with /rename, or Claude Code's handle when there isn't one. */
  name: string
  /** Claude Code's own short name, e.g. "projects-f4". */
  handle?: string
  renamed?: boolean
  cwd: string
  branch?: string | null
  kind: 'yours' | 'managed' | 'background'
  /** Set when Echo started this session itself, e.g. for an AI review. */
  task?: { purpose: 'ai_review' | 'review_question' | 'summary'; label: string; ref: string | null } | null
  /** Why Show terminal can't work for this agent (no terminal window, tmux, a background job), if it can't. */
  terminalUnavailable?: string | null
  status: AgentStatus
  model: string
  started: string
  active: string
  tokensToday: number
  tokensTotal: number
  contextPercent: number | null
  turns: number | null
  hourlyTokens: number[]
  title?: string | null
  summary?: string | null
  lastPrompt: string | null
  lastReply: string | null
  needs?: string | null
  loops: AgentLoop[]
  subagents: Subagent[]
  jobs: { state: string; detail: string }[]
}

export type CiState = 'passing' | 'failing' | 'running'
export type ReviewState = 'approved' | 'changes_requested' | 'review_required' | 'draft'

export interface PullRequest {
  key: string
  repo: string
  /** owner/name */
  fullName?: string
  number: number
  url: string
  jiraKey?: string
  title: string
  summary: string
  /** The full description, in Markdown. */
  description?: string | null
  author: string
  mine: boolean
  draft: boolean
  ci: CiState
  reviewState: ReviewState
  approvals?: number
  approvalsRequired?: number
  requestedFromMe: boolean
  opened: string
  updated: string
  additions: number
  deletions: number
  changedFiles: number
  commits: number
  reviews: { login: string; state: string }[]
  /** Only on PRs fetched outside the sync, which can be merged or closed. */
  state?: 'open' | 'merged' | 'closed'
}

export type GithubReason =
  | 'review_requested' | 'comment' | 'mention' | 'team_mention' | 'follow_up' | 'changes_requested'
  | 'ci_activity' | 'author' | 'assign' | 'state_change' | 'subscribed' | 'manual'
  | 'approved' | 'reviewed' | 'review_dismissed' | 'merged' | 'closed' | 'ready_for_review' | 'changes_requested_other' | 'reply' | 'line_comment'
  | 're_review_requested' | 'looks_ready'

export interface GithubNotification {
  id: string
  reason: GithubReason
  prKey: string
  title?: string | null
  /** Missing when the activity wasn't a comment, e.g. a status change. */
  actor: string | null
  body?: string | null
  at: string
  unread: boolean
  resolution?: string | null
  url?: string
  /** Whether the PR is yours, for "approved your PR" versus "approved the PR". */
  mine?: boolean
}

export type JiraCategory = 'todo' | 'in_progress' | 'code_review' | 'post_development' | 'done'

export interface JiraTicket {
  key: string
  url: string
  title: string
  type: string
  status: string
  category: JiraCategory
  priority: string
  assignee: string
  reporter: string
  sprint: string | null
  pr?: string
  description: string | null
  /** Unknown for older tickets loaded straight from Jira's search. */
  updated: string | null
  assignedToMe: boolean
  watching?: boolean
  reportedByMe?: boolean
  /** The boards it's on, by id, each with its place in that board's order. */
  boards?: Record<string, number>
  /** Jira's sub-task type, which gets the line on the board. */
  subtask?: boolean
  /** Its parent (e.g. its epic), once the board sync has looked it up. */
  parent?: { key: string; title: string | null; type: string | null; status: string | null } | null
}

export interface JiraBoardStatus {
  name: string
  /** Jira's status category: new, indeterminate or done. */
  category: string
  hidden: boolean
  /** Which of Echo's groups it falls in; the board gathers every "todo" status into one To Do column. */
  group?: JiraCategory
}

export interface JiraBoard {
  id: number
  name: string
  location: string | null
  filterId: number
  /** scrum, kanban or simple; unknown until its first sync for boards added before it was recorded. */
  type?: string
  statuses: JiraBoardStatus[]
  /** A scrum board's running sprint and the next few. */
  sprints: { id: number; name: string; state: 'active' | 'future' }[]
}

export interface JiraBoards {
  /** The board you follow; Echo follows one. */
  boards: JiraBoard[]
}

export type JiraKind = 'mention' | 'comment' | 'transition' | 'assigned'

export interface JiraRelatedTicket {
  key: string
  url: string
  title: string | null
  status: string | null
  relation?: string
}

/** Everything readable on a ticket, loaded when its panel opens. */
export interface TicketSessionOptions {
  /** Local checkouts set in Settings, which Claude works out the right one of with you. */
  repos: { repo: string; path: string }[]
  /** The last session Echo opened for this ticket, if any. */
  lastSession: { openedAt: string; live: boolean; resumable: boolean } | null
}

export interface JiraTicketDetail {
  key: string
  url: string
  description: string | null
  environment: string | null
  creator: string | null
  created: string | null
  updated: string | null
  due: string | null
  resolution: string | null
  resolved: string | null
  labels: string[]
  components: string[]
  fixVersions: string[]
  affectsVersions: string[]
  timeTracking: { originalEstimate?: string; remainingEstimate?: string; timeSpent?: string } | null
  parent: JiraRelatedTicket | null
  subtasks: JiraRelatedTicket[]
  links: JiraRelatedTicket[]
  /** url opens it in Jira; thumbnail, for images, loads from Jira with your login. */
  attachments: { name: string; size: number; type: string; author: string | null; created: string; url?: string; thumbnail?: string | null }[]
  moreDetails: string[]
  comments: { id: string; author: string | null; bot: boolean; created: string; text: string | null }[]
}

export interface JiraNotification {
  id: string
  kind: JiraKind
  key: string
  url?: string
  /** Missing for status moves and assignments, which acli doesn't attribute. */
  actor: string | null
  body?: string | null
  at: string
  unread: boolean
  resolution?: string | null
}

export interface WaitingItem {
  key: string
  source: 'agent' | 'github' | 'jira'
  kind: string
  label: string
  title: string
  actor: string | null
  detail: string | null
  at: string
  clears: string
  status: 'open' | 'resolved' | 'dismissed'
  resolution: string | null
  ref: { agentId?: string; prKey?: string; ticketKey?: string; notificationId?: string }
}

export interface Connection {
  key: 'github' | 'jira' | 'claude_hooks' | 'claude_integration'
  name: string
  connected: boolean
  optional?: boolean
  /** Echo can open Terminal to log this connection in. */
  setup?: boolean
  /** Set up in one click, without a login (Claude Code hooks). */
  instant?: boolean
  /** False when logging out would also log you out elsewhere (gh is shared with your terminal). */
  logout?: boolean
  detail: string | null
}

export interface ShellProps {
  waitingCount: number
  unreadCount: number
  missingConnections: string[]
  /** Hooks are installed, so pages can refresh the moment something happens. */
  live?: boolean
  /** Why Echo is keeping the computer awake right now, if it is. */
  keepAwake?: string | null
  /** When you're back if you're away, and when "Rest of today" would end. */
  away?: { until: string | null; restOfToday: string }
  /** Problems with Echo itself only you can fix: a lapsed or expiring sign-in, a blocked restart. */
  attention?: { id: string; title: string; message: string; command: string | null }[]
  /** The Mac's local network address, for opening Echo on a phone. */
  lanIp?: string | null
  updatedAt: string
}

export interface Stats {
  agents: { agents: number; busy: number; tokensUsed: number }
  github: { team: number; mine: number; watching: number }
  /** Unassigned is on your board (not the Backlog); To Do and Done are your own. `boards` is false until you choose a board. */
  jira: { unassigned: number; todo: number; done: number; boards: boolean }
}

export interface EndedSession {
  id: string
  title: string
  cwd: string
  branch: string | null
  ended: string
  tokensTotal: number
  turns: number
  lastReply: string
  resumeCommand: string
  cursor: string
}

export interface TranscriptMessage {
  role: 'you' | 'claude' | 'tool'
  text: string
  at: string | null
}

export interface AgentSummary {
  text: string
  model: string
  generatedAt: string
}

export interface NotificationSettings {
  desktop: boolean
  /** Where to allow Echo's notifications on this system, e.g. "System Settings → Notifications → Echo". */
  settingsHint: string
  /** Whether this computer can show them (e.g. notify-send is installed on Linux). */
  available: boolean
  scope: 'waiting' | 'custom'
  /** Every kind of notification Echo sends; the waiting ones are what "Waiting on you" covers. */
  types: { id: string; group: string; label: string; waiting?: boolean }[]
  /** The kinds Custom sends. */
  enabledTypes: string[]
  /** How often to say how many PRs wait for review, in minutes; 0 is off. */
  reminderMinutes: number
  reminderOptions: number[]
  /** Whether Echo guesses when a PR you reviewed looks ready for another look. */
  looksReady: boolean
  /** On a Mac: a coloured Echo icon per source, through a helper app each, so macOS asks permission for each. */
  colouredIcons: boolean
  colouredIconsAvailable: boolean
  /** When notifications may be sent; days are 0 (Sunday) to 6, times HH:MM in timeZone. */
  workingHours: { enabled: boolean; days: number[]; start: string; end: string; timeZone: string }
  sound: string
  sounds: string[]
}

export interface KeepAwakeSettings {
  mode: 'off' | 'agents' | 'working_hours'
  available: boolean
  current: string | null
  workingHoursOn: boolean
}

export interface TimeZoneSettings {
  preference: string
  detected: string
  current: string
  options: { value: string; label: string }[]
}

export interface GithubPageProps extends PageData {
  connected: boolean
  syncedAt: string | null
  pullRequests: PullRequest[]
  reviewQueue: PullRequest[]
  githubNotifications: GithubNotification[]
  team: string[]
  repos: string[]
}

export interface GithubPreferences {
  repos: string[]
  reposChosen: boolean
  team: string[]
  knownRepos: string[]
  knownPeople: { login: string; name: string | null }[]
  /** Teams to suggest, written org/team-slug. */
  knownTeams: { value: string; label: string }[]
  /** Where AI reviews read each repo's code from. */
  localRepos: { repo: string; path: string | null; suggestions: string[]; echoCopyBytes: number | null }[]
}

export interface JiraPageProps extends PageData {
  connected: boolean
  syncedAt: string | null
  jiraTickets: JiraTicket[]
  jiraNotifications: JiraNotification[]
  jiraBoards: JiraBoards
}

/** A ticket up for grabs on Find me work, with Claude's take once it has one. */
export interface WorkTicket {
  key: string
  url: string
  title: string
  type: string
  status: string
  priority: string
  due: string | null
  summary: string | null
  expected: string | null
  size: 'S' | 'M' | 'L' | null
  ready: boolean | null
  question: string | null
  tags: WorkTag[]
  summarisedAt: string | null
}

export type WorkTag = 'data_correction' | 'frontend' | 'backend' | 'investigation' | 'customer_reported'

export interface WorkList {
  tickets: WorkTicket[]
  top: number
  running: boolean
  summarised: number
  error: string | null
}

export interface JiraWorkPageProps extends JiraPageProps {
  work: WorkList
}

/** What every page gets: the shell plus whichever collections it shows. */
export interface PageData {
  shell: ShellProps
  agents: Agent[]
  pullRequests?: PullRequest[]
  githubNotifications?: GithubNotification[]
  jiraTickets?: JiraTicket[]
  jiraNotifications?: JiraNotification[]
  waiting?: { items: WaitingItem[]; total: number }
}

export interface OverviewProps {
  shell: ShellProps
  stats: Stats
  waiting: { items: WaitingItem[]; total: number }
  reviewQueue: { items: PullRequest[]; total: number }
  agents: Agent[]
  pullRequests: PullRequest[]
  githubNotifications: GithubNotification[]
  jiraTickets: JiraTicket[]
  jiraNotifications: JiraNotification[]
  connections: Connection[]
}

export interface DiffLine {
  kind: 'context' | 'add' | 'del'
  old: number | null
  new: number | null
  text: string
}

export interface DiffFile {
  path: string
  previousPath: string | null
  status: string
  additions: number
  deletions: number
  hunks: { header: string; context: string; lines: DiffLine[] }[]
  tooLarge: boolean
}

export interface ReviewComment {
  id: number
  path: string
  line: number
  side: 'LEFT' | 'RIGHT'
  startLine: number | null
  body: string
  state: 'staged' | 'committed' | 'removed' | 'sent'
  author: 'ai' | 'you'
  severity: 'high' | 'medium' | 'low' | 'nit' | null
  evidence: string | null
  notes: { role: 'you' | 'claude' | 'error'; text: string }[]
  asking: boolean
  /** Set when this is a reply to an earlier thread on GitHub rather than a new comment on a line. */
  threadId: string | null
}

export interface ReviewDraft {
  id: number
  prKey: string
  headSha: string | null
  status: 'draft' | 'sent'
  aiStatus: 'idle' | 'queued' | 'running' | 'done' | 'failed'
  /** What you asked Claude to focus on, if anything. */
  aiGuidance?: string | null
  /** What the last AI review did with each finding. */
  aiReport?: { summary: string; added: number; leftOut: { path: string; line: number; body: string; reason: string }[] } | null
  aiError: string | null
  sentAt: string | null
  githubUrl: string | null
  comments: ReviewComment[]
}

export interface ReviewPageProps {
  /** Your skill for Rewrite in your words, by name; the button only shows when there is one. */
  rewriteSkill?: string | null
  shell: ShellProps
  agents: Agent[]
  error?: string
  pullRequest?: PullRequest
  headSha?: string
  /** When the PR was merged; reviewing is closed from then on. */
  mergedAt?: string | null
  files?: DiffFile[]
  review?: ReviewDraft
}

export interface PullRequestComment {
  id: string
  kind: 'comment' | 'review' | 'line'
  author: string | null
  bot: boolean
  body: string
  at: string
  url: string | null
  state?: string
  path?: string
  line?: number | null
  /** The id of the line comment this is a reply to, or absent for a thread's root. */
  replyTo?: string | null
}

export interface SkillOption {
  id: string
  name: string
  description: string
  /** echo: shipped with Echo · user: ~/.claude/skills · repo: the repo's .claude/skills */
  source: 'echo' | 'user' | 'repo'
}

export interface SkillChoice {
  repo: string
  /** Set when this repo uses its own skill instead of the action's. */
  override: string | null
  current: SkillOption
  options: SkillOption[]
}

export interface SkillAction {
  action: 'ai_review' | 'review_question' | 'summary' | 'ticket_session' | 'rewrite'
  label: string
  perRepo: boolean
  /** No skill until you choose one (Rewrite in your words); its button only shows once you do. */
  optional: boolean
  current: SkillOption | null
  options: SkillOption[]
  repos: SkillChoice[]
}

export interface ContextExtra {
  kind: 'file' | 'skill'
  value: string
  repo: string | null
  found?: boolean
}

export interface ContextFile {
  label: string
  path: string
  chars: number
}

export interface ClaudeSettings {
  /** How many AI reviews run at once; more wait their turn. */
  reviewLimit: number
  reviewLimitOptions: number[]
  skills: SkillAction[]
  context: {
    global: ContextFile[]
    repos: { repo: string; files: ContextFile[] }[]
    /** Files and skills you added; repo null means every run. */
    extras: ContextExtra[]
  }
}

/** An earlier, still unresolved review thread on a PR, from any author. */
export interface ReviewThread {
  id: string
  resolved: boolean
  path: string
  side: 'LEFT' | 'RIGHT'
  line: number | null
  startLine: number | null
  /** The code it was left on has changed, so it has no line in the current diff. */
  outdated: boolean
  originalLine: number | null
  comments: { id: string; author: string | null; body: string; at: string; url: string | null }[]
}
