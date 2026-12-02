# Keeps the syncs going if Solid Queue's scheduler stops starting them. Runs in
# the web server: when the scheduler has been quiet for a few minutes it starts
# the syncs itself, and it clears out jobs left behind by a worker that died.
# When no sync has even started for half an hour (the computer slept, or the
# queue is stuck) it restarts Echo, so everything starts fresh without you.
module SyncWatchdog
  CHECK_EVERY = 60
  # Wakes are spotted by the wall clock jumping between these short ticks, the
  # same on macOS, Linux and Windows: the process doesn't run while asleep.
  TICK = 5
  KEEP_AWAKE_EVERY = 15
  WOKE_AFTER_GAP = 60
  STALLED_AFTER = 3.minutes
  RESTART_AFTER = 30.minutes
  COVERING = "sync_watchdog_covering_since".freeze
  RESTARTED = "sync_watchdog_restarted_at".freeze
  JOBS = [ GithubSyncJob, JiraSyncJob, NotifyJob ].freeze
  mattr_accessor :restart_file, default: Rails.root.join("tmp/restart.txt")

  def self.start
    Thread.new do
      # Sync straight away on boot, e.g. after restarting from a long pause,
      # rather than waiting for the scheduler's next minute.
      Rails.application.executor.wrap { JOBS.each(&:perform_later) }
      ticked = checked = awake_checked = Time.now
      loop do
        sleep TICK
        now = Time.now
        if now - awake_checked >= KEEP_AWAKE_EVERY
          Rails.application.executor.wrap { KeepAwake.update }
          awake_checked = now
        end
        if now - ticked > WOKE_AFTER_GAP
          Rails.application.executor.wrap { SyncWatchdog.woke(now - ticked) }
          checked = now
        elsif now - checked >= CHECK_EVERY
          Rails.application.executor.wrap { SyncWatchdog.check }
          checked = now
        end
        ticked = now
      rescue StandardError => e
        Rails.logger.warn("Sync watchdog: #{e.class}: #{e.message}")
      end
    end
  end

  # Runs that were going when the computer slept are stuck on dead network
  # connections, and would hold up the next ones until their time limit. End
  # them and sync straight away.
  def self.woke(asleep_for)
    Rails.logger.warn("Sync watchdog: woke after #{asleep_for.round}s; stopping stuck runs and syncing now")
    CommandRunner.stop_all
    # A moment for the stopped runs to let go of their sync's lock, or these would skip.
    JOBS.each { it.set(wait: 3.seconds).perform_later }
  end

  def self.stalled?(last = SyncHealth.last_scheduled_at) = last.nil? || last < STALLED_AFTER.ago

  def self.check
    return restart if restart?

    release_orphans
    last = SyncHealth.last_scheduled_at
    unless stalled?(last)
      Setting.find_by(key: COVERING)&.destroy
      return
    end

    Setting[COVERING] ||= Time.current.iso8601
    JOBS.each(&:perform_later)
  end

  # Up long enough to have synced, yet nothing has started since before the
  # pause, and not already restarted for it. Puma's tmp_restart plugin does the
  # restart; the job queue comes back with it.
  def self.restart?
    last = SyncHealth::SOURCES.keys.filter_map { SyncHealth.state(it)["last_attempt_at"] }.max&.then { Time.zone.parse(it) }
    restarted = Setting[RESTARTED]&.then { Time.zone.parse(it) }
    Rails.application.config.x.booted_at < RESTART_AFTER.ago && last.present? && last < RESTART_AFTER.ago && (restarted.nil? || restarted < last)
  end

  def self.restart
    Rails.logger.warn("Sync watchdog: no sync has started for #{RESTART_AFTER.inspect}; restarting Echo")
    Setting[RESTARTED] = Time.current.iso8601
    return Rails.logger.warn("Sync watchdog: a fresh copy of Echo didn't start; keeping this one") unless BootCheck.passes?

    FileUtils.touch(restart_file)
  end

  # Jobs claimed by a worker that has since died (e.g. replaced after the computer
  # slept) would otherwise sit "in progress" for good.
  def self.release_orphans
    orphans = SolidQueue::ClaimedExecution.orphaned
    return if orphans.none?

    Rails.logger.warn("Sync watchdog: failing #{orphans.count} job(s) left by a worker that died")
    orphans.fail_all_with(SolidQueue::Processes::ProcessMissingError.new)
  end

  private_class_method :release_orphans, :restart
end
