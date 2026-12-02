# The overview's search: live agents by name, title and summary, PRs by title
# and description, Jira tickets by title and description, and tickets Find me
# work summarised by what Claude said about them. Every word has to appear;
# matches in the title come first. Before you type, it offers Find me work's top picks.
module QuickSearch
  LIMIT = 5
  MIN_LENGTH = 2

  def self.call(query)
    words = query.to_s.downcase.split
    work = self.work
    return { agents: [], pull_requests: [], tickets: [], work: work.first(Jira::FindWork::TOP).map { it.except(:text) } } if query.to_s.strip.length < MIN_LENGTH

    summarised = work.pluck(:id).to_set
    { agents: rank(agents, words), pull_requests: rank(pull_requests, words),
      tickets: rank(tickets.reject { summarised.include?(it[:id]) }, words), work: rank(work, words) }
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

  # Up for grabs and summarised, in Find me work's order.
  def self.work
    Jira::FindWork.list[:tickets].select { it[:summary] }.map do |t|
      { id: t[:key], title: t[:title], meta: [ t[:key], t[:size] && "Size #{t[:size]}", t[:priority] ].compact.join(" · "),
        summary: t[:summary], expected: t[:expected], text: [ t[:summary], t[:expected] ].join(" "), link: "/jira?#{{ ticket: t[:key] }.to_query}" }
    end
  end

  private_class_method :rank, :agents, :pull_requests, :tickets, :work
end
