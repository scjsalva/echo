# Problems with Echo itself that only you can fix, shown as a banner on every
# page and sent once as a notification: a sign-in that lapsed or is about to,
# or a restart that couldn't go ahead.
module Attention
  def self.items = SignIns.problems + BootCheck.problems
end
