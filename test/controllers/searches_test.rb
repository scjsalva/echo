require "test_helper"

class SearchesControllerTest < ActionDispatch::IntegrationTest
  test "returns grouped results" do
    JiraTicket.create!(key: "APP-1", title: "Video player freezes")

    ClaudeCode::Session.stub(:live, []) { get "/api/search", params: { q: "player" } }

    assert_response :success
    assert_equal [ "APP-1" ], response.parsed_body["tickets"].pluck("id")
    assert_equal [], response.parsed_body["pullRequests"]
  end
end
