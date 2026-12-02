# Boots a fresh copy of Echo, without serving anything, before Echo restarts
# itself. If something outside Echo broke since it started (e.g. Ruby can't load
# a library after a Homebrew upgrade), the running copy is kept instead of being
# replaced by one that can't start, and you're told why.
module BootCheck
  BLOCKED = "restart_blocked".freeze
  TIMEOUT = 2.minutes

  # True when a fresh copy boots. Otherwise records why, for the banner.
  def self.passes?
    error = boot_error
    Setting[BLOCKED] = error && { at: Time.current.iso8601, error: }.to_json
    error.nil?
  end

  def self.problems
    blocked = Setting[BLOCKED]&.then { JSON.parse(it) } or return []

    [ { id: "restart-blocked-#{blocked['at']}", title: "Echo can't restart", command: nil,
        message: "A fresh copy of Echo didn't start, so this one is still running. #{blocked['error']}" } ]
  end

  # A server that booted fine clears it.
  def self.clear = Setting[BLOCKED] = nil

  # Nil when it boots; otherwise the error's first line, without the backtrace.
  def self.boot_error
    _, error, status = CommandRunner.capture(Rails.root.join("bin/rails").to_s, "runner", "exit 0", timeout: TIMEOUT.to_i)
    return if status.success?

    line = error.lines.find { it.match?(/error/i) } || error.lines.first || "It exited with status #{status.exitstatus}."
    line.sub(/\A\S+:\d+:in '[^']+': /, "").strip.truncate(300)
  rescue CommandRunner::TimedOut
    "It took longer than #{TIMEOUT.inspect} to start."
  end

  private_class_method :boot_error
end
