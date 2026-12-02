require "test_helper"

class QuickSearchTest < ActiveSupport::TestCase
  setup do
    GithubPullRequest.create!(key: "acme/app#7", data: { key: "acme/app#7", title: "Add caption uploads", description: "Lets editors upload VTT files", author: "dana" })
    GithubPullRequest.create!(key: "acme/app#8", data: { key: "acme/app#8", title: "Fix the player", description: "Captions overlapped the controls", author: "lee" })
    JiraTicket.create!(key: "APP-1", title: "Video player freezes", description: "Happens with captions on", status: "To Do")
    JiraBoardTicket.create!(board_id: 1, key: "APP-2", data: { key: "APP-2", title: "Caption editor", status: "Done" })
  end

  WORK = [
    { key: "APP-3", title: "Renewals stuck", size: "S", priority: "High", summary: "Learners never asked to renew", expected: "Run the one-off per customer" },
    { key: "APP-1", title: "Video player freezes", size: "M", priority: nil, summary: "Captions freeze playback", expected: "Profile the caption renderer" },
    { key: "APP-4", title: "Not summarised yet", summary: nil }
  ].freeze

  def search(query, work: []) = ClaudeCode::Session.stub(:live, []) { Jira::FindWork.stub(:list, { tickets: work }) { QuickSearch.call(query) } }

  test "finds PRs and tickets by title or description, titles first" do
    found = search("caption")

    assert_equal [ "Add caption uploads", "Fix the player" ], found[:pull_requests].pluck(:title)
    assert_equal [ "Caption editor", "Video player freezes" ], found[:tickets].pluck(:title)
    assert_equal "/github?pr=acme%2Fapp%237", found[:pull_requests].first[:link]
    assert_equal "APP-2 · Done", found[:tickets].first[:meta]
  end

  test "every word has to match, and a key alone doesn't" do
    assert_equal [ "Fix the player" ], search("captions controls")[:pull_requests].pluck(:title)
    assert_empty search("APP-1")[:tickets]
  end

  test "finds live agents by name, title or summary" do
    agent = Struct.new(:to_agent).new({ id: "s1", name: "echo-work", title: "Quick search", summary: "Adding search to the overview" })
    found = ClaudeCode::Session.stub(:live, [ agent ]) { QuickSearch.call("overview") }

    assert_equal [ { id: "s1", title: "Quick search", meta: "echo-work", link: "/agents?agent=s1" } ], found[:agents]
  end

  test "a single character searches nothing" do
    assert_equal({ agents: [], pull_requests: [], tickets: [], work: [] }, search("c"))
  end

  test "before you type, it offers Find me work's summarised picks in order" do
    picks = search("", work: WORK)[:work]

    assert_equal [ "APP-3", "APP-1" ], picks.pluck(:id)
    assert_equal({ id: "APP-3", title: "Renewals stuck", meta: "APP-3 · Size S · High", summary: "Learners never asked to renew",
                   expected: "Run the one-off per customer", link: "/jira?ticket=APP-3" }, picks.first)
  end

  test "finds work by what Claude said about it, and doesn't list it again as a ticket" do
    assert_equal [ "APP-3" ], search("one-off customer", work: WORK)[:work].pluck(:id)

    found = search("freezes", work: WORK)
    assert_equal [ "APP-1" ], found[:work].pluck(:id)
    assert_empty found[:tickets]
  end
end
