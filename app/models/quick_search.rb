# The overview's search: live agents by name, title and summary, PRs by title
# and description, and Jira tickets by title and description. Every word has to
# appear; matches in the title come first.
module QuickSearch
  LIMIT = 5
  MIN_LENGTH = 2

  def self.call(query)
    words = query.to_s.downcase.split
    return { agents: [], pull_requests: [], tickets: [] } if query.to_s.strip.length < MIN_LENGTH

    { agents: rank(agents, words), pull_requests: rank(pull_requests, words), tickets: rank(tickets, words) }
  end

  def self.rank(items, words)
    items.each_with_index.filter_map do |item, index|
      title = item[:title].to_s.downcase
      next unless words.all? { "#{title} #{item[:text].to_s.downcase}".include?(it) }

      [ words.all? { title.include?(it) } ? 0 : 1, index, item.except(:text) ]
    end.sort.first(LIMIT).map(&:last)
  end

  def self.agents
    ClaudeCode::Session.live.map(&:to_agent).map do |agent|
      { id: agent[:id], title: agent[:title].presence || agent[:name], meta: agent[:name], text: [ agent[:name], agent[:summary] ].join(" "),
        link: "/agents?#{{ agent: agent[:id] }.to_query}" }
    end
  end

  def self.pull_requests
    GithubPullRequest.order(updated_at: :desc).map(&:data).map do |pr|
      { id: pr["key"], title: pr["title"], meta: "#{pr['key'].split('/').last} · #{pr['author']}", text: pr["description"],
        link: "/github?#{{ pr: pr['key'] }.to_query}" }
    end
  end

  # Board tickets only carry a title; the ones Echo knows more about have a description too.
  def self.tickets
    known = JiraTicket.order(jira_updated_at: :desc).map do |t|
      { id: t.key, title: t.title, meta: [ t.key, t.status ].compact.join(" · "), text: t.description, link: "/jira?#{{ ticket: t.key }.to_query}" }
    end
    board = JiraBoardTicket.where.not(key: known.pluck(:id)).order(updated_at: :desc).map(&:data).uniq { it["key"] }.map do |t|
      { id: t["key"], title: t["title"], meta: [ t["key"], t["status"] ].compact.join(" · "), link: "/jira?#{{ ticket: t['key'] }.to_query}" }
    end
    known + board
  end

  private_class_method :rank, :agents, :pull_requests, :tickets
end
