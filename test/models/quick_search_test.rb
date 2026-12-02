require "test_helper"

class QuickSearchTest < ActiveSupport::TestCase
  setup do
    GithubPullRequest.create!(key: "acme/app#7", data: { key: "acme/app#7", title: "Add caption uploads", description: "Lets editors upload VTT files", author: "dana" })
    GithubPullRequest.create!(key: "acme/app#8", data: { key: "acme/app#8", title: "Fix the player", description: "Captions overlapped the controls", author: "lee" })
    JiraTicket.create!(key: "APP-1", title: "Video player freezes", description: "Happens with captions on", status: "To Do")
    JiraBoardTicket.create!(board_id: 1, key: "APP-2", data: { key: "APP-2", title: "Caption editor", status: "Done" })
  end

  def search(query) = ClaudeCode::Session.stub(:live, []) { QuickSearch.call(query) }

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
    assert_equal({ agents: [], pull_requests: [], tickets: [] }, search("c"))
  end
end
