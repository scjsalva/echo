# Sign-ins Echo depends on that have lapsed or are about to. A status check
# alone isn't enough: acli can say it's authenticated while every call comes back
# unauthorized, so a sync failing with a sign-in error counts as signed out too.
# Signed out of gh or acli altogether shows as not connected instead.
module SignIns
  EXPIRING_WITHIN = 3.days
  AUTH_ERRORS = { "github" => /401|bad credentials|gh auth login|authentication required/i, "jira" => /unauthori[sz]ed|auth login/i }.freeze
  LOGIN_COMMANDS = { "github" => Github::Connection::LOGIN_COMMAND, "jira" => Jira::Connection::LOGIN_COMMAND }.freeze
  NAMES = { "github" => "GitHub", "jira" => "Jira" }.freeze
  CLAUDE_LOGIN = "claude auth login".freeze

  def self.problems = [ claude, *AUTH_ERRORS.keys.map { sync_signed_out(it) } ].compact

  def self.claude
    status = Rails.cache.fetch("claude-sign-in", expires_in: 5.minutes, skip_nil: true) { claude_status } or return
    return { id: "claude-signed-out", title: "Claude is signed out", command: CLAUDE_LOGIN,
             message: "AI reviews, Ask AI and Rewrite won't work until you sign in again." } unless status["loggedIn"]

    ends = status["loginExpiresAt"]&.then { Time.zone.parse(it) }
    return unless ends && ends < EXPIRING_WITHIN.from_now

    date = ends.in_time_zone(LocalTimeZone.current).strftime("%a %-d %b")
    { id: "claude-expiring-#{ends.to_date}", title: "Claude's sign-in ends #{date}", command: CLAUDE_LOGIN,
      message: "Sign in again before then, or AI reviews, Ask AI and Rewrite will stop working." }
  end

  # The last run failed with a sign-in error and nothing has succeeded since. Its id
  # stays the same until a sync succeeds, so it's only notified once.
  def self.sync_signed_out(source)
    state = SyncHealth.state(source)
    failed_at, succeeded_at = state.values_at("last_error_at", "last_success_at").map { it && Time.zone.parse(it) }
    return unless failed_at && (succeeded_at.nil? || failed_at > succeeded_at) && state["last_error"].to_s.match?(AUTH_ERRORS[source])

    { id: "#{source}-signed-out-#{succeeded_at&.to_i}", title: "#{NAMES[source]} is signed out", command: LOGIN_COMMANDS[source],
      message: "#{NAMES[source]} sync is failing because the sign-in expired." }
  end

  # Nil when it can't tell, e.g. claude isn't installed.
  def self.claude_status
    output, _, status = CommandRunner.capture("claude", "auth", "status", timeout: 20)
    JSON.parse(output) if status.success?
  rescue Errno::ENOENT, JSON::ParserError, CommandRunner::TimedOut, CommandRunner::Stopped
    nil
  end

  private_class_method :claude, :sync_signed_out, :claude_status
end
