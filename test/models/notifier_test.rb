require "test_helper"

class NotifierTest < ActiveSupport::TestCase
  setup do
    @sent = []
    @home = DesktopNotification.home
    DesktopNotification.home = Pathname(Dir.mktmpdir("echo-notifier"))
    # Stands in for the helper app: reads what Echo queued, like the real one does.
    DesktopNotification.runner = lambda do |*args|
      next unless args.first == "open"

      DesktopNotification.home.join("outbox").children.sort.each do |payload|
        @sent << payload.read.split("\n", -1)
        payload.delete
      end
    end
  end

  teardown do
    DesktopNotification.runner = ->(*) { true }
    DesktopNotification.home = @home
  end

  def dashboard(agents: [], jira_notifications: [], jira_tickets: [])
    Dashboard.new(data: { agents:, jira_notifications:, jira_tickets: }, dismissed_keys: [])
  end

  def blocked_agent(needs_at) = { id: "a1", name: "app-a1", needs: "Allow Bash(ls)", needs_at:, active: Time.current, loops: [] }

  test "the first run only records what's already waiting" do
    Notifier.deliver_new(dashboard(agents: [ blocked_agent(1.minute.ago) ]))

    assert_empty @sent
    assert_equal 1, Delivery.count
  end

  test "sends each new block once, with the chosen sound" do
    Setting[Notifier::SEEDED] = "1"
    Notifier.update(sound: "Ping")
    at = 1.minute.ago

    2.times { Notifier.deliver_new(dashboard(agents: [ blocked_agent(at) ])) }

    assert_equal [ [ "Waiting on you", "", "Agent · Allow Bash(ls) · app-a1", "Ping.aiff", "#{DesktopNotification.base_url}/agents?agent=a1" ] ], @sent
  end

  test "a new permission request on the same agent is a new notification" do
    Setting[Notifier::SEEDED] = "1"

    Notifier.deliver_new(dashboard(agents: [ blocked_agent(5.minutes.ago) ]))
    Notifier.deliver_new(dashboard(agents: [ blocked_agent(1.minute.ago) ]))

    assert_equal 2, @sent.size
  end

  test "custom only sends the kinds you keep ticked" do
    Setting[Notifier::SEEDED] = "1"
    Notifier.update(scope: "custom", types: Notifier::TYPES.pluck(:id) - %w[jira.transition])
    moved = { id: "t1", kind: "transition", key: "APP-1", actor: "Dana", body: "To Do → Done", at: Time.current, unread: true }
    comment = { id: "c1", kind: "comment", key: "APP-1", actor: "Dana", body: "Looks good", at: Time.current, unread: true }

    Notifier.deliver_new(dashboard(jira_notifications: [ moved, comment ]))

    assert_equal [ 'Dana commented: "Looks good"' ], @sent.map(&:third)
  end

  test "unticked kinds still show in the inbox but don't count as unread" do
    Notifier.update(scope: "custom", types: Notifier::TYPES.pluck(:id) - %w[jira.transition])
    moved = { id: "t1", kind: "transition", key: "APP-1", actor: "Dana", body: "To Do → Done", at: Time.current, unread: true }
    comment = { id: "c1", kind: "comment", key: "APP-1", actor: "Dana", body: "Looks good", at: Time.current, unread: true }

    board = dashboard(jira_notifications: [ moved, comment ])

    assert_equal [ [ "t1", false ], [ "c1", true ] ], board.jira_notifications.map { it.values_at(:id, :unread) }
    assert_equal 1, board.shell_props[:unread_count]
  end

  test "custom can turn off waiting items too" do
    Setting[Notifier::SEEDED] = "1"
    Notifier.update(scope: "custom", types: [])

    Notifier.deliver_new(dashboard(agents: [ blocked_agent(1.minute.ago) ]))

    assert_empty @sent
  end

  test "the old Everything setting reads as Custom with everything on" do
    Setting["notify_scope"] = "everything"

    assert_equal "custom", Notifier.preferences[:scope]
    assert_equal Notifier::TYPES.pluck(:id), Notifier.preferences[:enabled_types]
  end

  test "kinds of notification added later start on under Custom" do
    Notifier.update(scope: "custom", types: Notifier::TYPES.pluck(:id) - %w[github.merged])

    # Only what you unticked is stored, so anything not in it is on.
    assert_equal [ "github.merged" ], JSON.parse(Setting["notify_types_off"])
    assert_equal Notifier::TYPES.pluck(:id) - %w[github.merged], Notifier.enabled_types
  end

  test "reminds how many unapproved PRs wait for review, once per interval" do
    Setting[Notifier::SEEDED] = "1"
    queue = [ { review_state: "review_required" }, { review_state: "approved" }, { review_state: "changes_requested" } ]
    board = dashboard
    board.define_singleton_method(:unapproved_reviews) { queue.reject { it[:review_state] == "approved" } }

    travel_to Time.zone.parse("2026-09-25 10:05") do
      2.times { Notifier.deliver_new(board) }
    end
    assert_equal [ [ "Review queue", "", "GitHub · 2 PRs waiting for review" ] ], @sent.map { it.first(3) }

    travel_to(Time.zone.parse("2026-09-25 10:31")) { Notifier.deliver_new(board) }
    assert_equal 2, @sent.size

    Notifier.update(reminder_minutes: 0)
    travel_to(Time.zone.parse("2026-09-25 11:31")) { Notifier.deliver_new(board) }
    assert_equal 2, @sent.size
  end

  test "unticking the review reminder under Custom turns it off" do
    Setting[Notifier::SEEDED] = "1"
    board = dashboard
    board.define_singleton_method(:unapproved_reviews) { [ { review_state: "review_required" } ] }
    Notifier.update(scope: "custom", types: Notifier::TYPES.pluck(:id) - %w[system.review_reminder])

    Notifier.deliver_new(board)

    assert_empty @sent
  end

  test "tells you when an AI review finishes or fails, once per run" do
    Setting[Notifier::SEEDED] = "1"
    GithubPullRequest.create!(key: "acme/app#7", data: { "title" => "Add b" })
    review = Review.for("acme/app#7")
    review.comments.create!(path: "app/x.rb", line: 2, side: "RIGHT", body: "nil.size raises", author: "ai")
    review.update!(ai_status: "done", ai_finished_at: Time.current)

    2.times { Notifier.deliver_new(dashboard) }
    assert_equal [ [ "AI review done", "", "GitHub · app#7 · 1 comment staged · Add b", "Glass.aiff", "#{DesktopNotification.base_url}/reviews/acme/app/7" ] ], @sent

    review.update!(ai_status: "failed", ai_error: "gh timed out", ai_finished_at: 1.minute.from_now)
    Notifier.deliver_new(dashboard)
    assert_equal [ "AI review failed", "", "GitHub · app#7 · Failed: gh timed out" ], @sent.last.first(3)
  end

  test "unticking finished AI reviews under Custom turns them off" do
    Setting[Notifier::SEEDED] = "1"
    Review.for("acme/app#7").update!(ai_status: "done", ai_finished_at: Time.current)
    Notifier.update(scope: "custom", types: Notifier::TYPES.pluck(:id) - %w[agent.review_done])

    Notifier.deliver_new(dashboard)

    assert_empty @sent
  end

  test "a PR that looks ready is sent only while that's turned on, in Simple as well as Custom" do
    Setting[Notifier::SEEDED] = "1"
    looks = { id: "9", reason: "looks_ready", pr_key: "acme/app#7", title: "Add b", actor: "dana", unread: true, at: Time.current }
    board = Dashboard.new(data: { github_notifications: [ looks ] }, dismissed_keys: [])

    Notifier.deliver_new(board)
    assert_empty @sent

    Notifier.update(looks_ready: true)
    2.times { Notifier.deliver_new(board) }
    assert_equal [ [ "Add b", "", "GitHub · app#7 · dana's PR looks ready for another look" ] ], @sent.map { it.first(3) }
  end

  test "rejects unknown reminder intervals" do
    assert_raises(ArgumentError) { Notifier.update(reminder_minutes: 7) }
  end

  test "GitHub reasons it doesn't list count as other activity" do
    assert_equal "github.other", Notifier.type_of("github", "approval_requested")
    assert_equal "github.merged", Notifier.type_of("github", "merged")
    assert_equal "github.mention", Notifier.type_of("github", "team_mention")
  end

  test "outside working hours nothing is sent, and it arrives when they start" do
    Setting[Notifier::SEEDED] = "1"
    LocalTimeZone.preference = "UTC"
    WorkingHours.update(enabled: true, days: (0..6).to_a, start: "09:00", finish: "17:00")

    blocked_at = Time.utc(2026, 9, 28, 2, 59)

    travel_to(Time.utc(2026, 9, 28, 3, 0)) { Notifier.deliver_new(dashboard(agents: [ blocked_agent(blocked_at) ])) }
    assert_empty @sent

    # The same agent, still blocked, once hours start.
    travel_to(Time.utc(2026, 9, 28, 9, 0)) { Notifier.deliver_new(dashboard(agents: [ blocked_agent(blocked_at) ])) }
    assert_equal [ "Allow Bash(ls) · app-a1" ], @sent.map { it.third.split(" · ", 2).last }
  end

  test "while you're away only your agents notify, and what came in isn't sent when you're back" do
    Setting[Notifier::SEEDED] = "1"
    Notifier.update(scope: "custom")
    comment = { id: "c1", kind: "comment", key: "APP-1", actor: "Dana", body: "Looks good", at: Time.current, unread: true }
    board = dashboard(agents: [ blocked_agent(1.minute.ago) ], jira_notifications: [ comment ])
    Away.start("today")

    Notifier.deliver_new(board)
    assert_equal [ "Waiting on you" ], @sent.map(&:first)
    assert_equal [ "agent" ], Notifier.alerts(board).pluck(:source)

    Away.stop
    Notifier.deliver_new(board)
    assert_equal 1, @sent.size
  end

  test "tells you once when a sign-in lapses" do
    Setting[Notifier::SEEDED] = "1"
    item = { id: "jira-signed-out-1", title: "Jira is signed out", message: "Jira sync is failing because the sign-in expired.", command: "acli jira auth login --web" }

    Attention.stub(:items, [ item ]) { 2.times { Notifier.deliver_new(dashboard) } }

    assert_equal [ [ "Jira is signed out", "", "Echo · Jira sync is failing because the sign-in expired. Run: acli jira auth login --web", "Glass.aiff", "#{DesktopNotification.base_url}/settings#connections" ] ], @sent
  end

  test "rejects unknown notification types" do
    assert_raises(ArgumentError) { Notifier.update(types: %w[github.everything]) }
  end

  test "stays quiet when desktop notifications are off, and only covers everything when asked" do
    Setting[Notifier::SEEDED] = "1"
    comment = { id: "c1", kind: "comment", key: "APP-1", actor: "Dana", body: "Looks good", at: Time.current, unread: true }

    Notifier.deliver_new(dashboard(jira_notifications: [ comment ]))
    assert_empty @sent

    Notifier.update(scope: "custom")
    Notifier.deliver_new(dashboard(jira_notifications: [ comment.merge(id: "c2") ]))
    assert_equal [ "Jira · APP-1", "", 'Dana commented: "Looks good"' ], @sent.sole.first(3)

    Notifier.update(desktop: false)
    Notifier.deliver_new(dashboard(jira_notifications: [ comment.merge(id: "c3") ]))
    assert_equal 1, @sent.size
  end

  test "rejects unknown scopes and sounds" do
    assert_raises(ArgumentError) { Notifier.update(scope: "sometimes") }
    assert_raises(ArgumentError) { Notifier.update(sound: "Airhorn") }
  end

  test "in-app alerts only show when OS notifications won't" do
    DesktopNotification.stub(:available?, true) do
      assert_not Notifier.in_app?

      Notifier.update(desktop: false)
      assert Notifier.in_app?
    end
    DesktopNotification.stub(:available?, false) { assert Notifier.in_app? }
  end
end
