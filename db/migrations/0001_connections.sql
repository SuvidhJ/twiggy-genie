-- Assistants that a person connected by pressing "Allow" (src/connect). One row for each time it was pressed.
create table connections (
  id text primary key,
  user_id text not null references users on delete cascade,
  client_id text not null,
  label text not null check (char_length(label) between 1 and 40),  -- the name the assistant gave
  redirect_uri text not null,
  challenge text,                                       -- set while the code waits to be exchanged, then null
  secret_hash text not null,                            -- the one secret that works next: the code, then each refresh token
  created_at timestamptz not null default now(),
  refreshed_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on connections (user_id);

-- A token with a connection works only at /connect/mcp, one without only at /mcp. Removing a connection removes its tokens.
alter table mcp_tokens add column connection_id text references connections on delete cascade;
create index on mcp_tokens (connection_id);

grant select, insert, update, delete on connections to genie_app;
