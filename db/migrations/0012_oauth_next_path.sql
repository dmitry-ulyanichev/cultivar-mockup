-- Preserve the post-auth destination across the OAuth handshake.
alter table oauth_states
  add column next_path text;
