require "test_helper"

class SignInsTest < ActiveSupport::TestCase
  def claude(status) = SignIns.stub(:claude_status, status) { SignIns.problems }

  test "Claude signed out, or ending within three days" do
    LocalTimeZone.preference = "UTC"
    travel_to Time.utc(2026, 12, 9, 12) do
      assert_equal [ "Claude is signed out" ], claude({ "loggedIn" => false }).pluck(:title)
      assert_equal [ "Claude's sign-in ends Fri 11 Dec" ], claude({ "loggedIn" => true, "loginExpiresAt" => "2026-12-11T23:30:07Z" }).pluck(:title)
      assert_empty claude({ "loggedIn" => true, "loginExpiresAt" => "2026-12-20T00:00:00Z" })
      assert_empty claude(nil)
    end
  end

  test "a sync failing with a sign-in error counts as signed out until a sync works again" do
    SyncHealth.record("jira", "last_success_at" => 1.hour.ago.iso8601, "last_error_at" => 1.minute.ago.iso8601,
                              "last_error" => "unauthorized: use 'acli [product] auth login' to authenticate")
    problem = claude(nil).sole
    assert_equal [ "Jira is signed out", Jira::Connection::LOGIN_COMMAND ], problem.values_at(:title, :command)

    SyncHealth.record("jira", "last_error_at" => Time.current.iso8601)
    assert_equal problem[:id], claude(nil).sole[:id], "the same lapse is notified once"

    SyncHealth.record("jira", "last_success_at" => 1.second.from_now.iso8601)
    assert_empty claude(nil)
  end

  test "other sync errors aren't a sign-in problem" do
    SyncHealth.record("github", "last_error_at" => Time.current.iso8601, "last_error" => "error connecting to api.github.com")

    assert_empty claude(nil)
  end
end
