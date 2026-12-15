-- Guild links and active comps. Not items: they stay out of /changes and seq.
-- "Active" is its own table, not a field in the comp body, so an older
-- AxiForge saving a comp can't drop it.
CREATE TABLE IF NOT EXISTS team_guilds (
  team_id    TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  guild_id   TEXT NOT NULL,          -- GW2 guild GUID, upper-cased
  guild_name TEXT NOT NULL,          -- from /v2/guild/:id (public), for display
  guild_tag  TEXT,
  linked_by  TEXT NOT NULL REFERENCES users(id),
  linked_at  TEXT NOT NULL,
  PRIMARY KEY (team_id, guild_id)
);
CREATE INDEX IF NOT EXISTS team_guilds_guild ON team_guilds(guild_id);

CREATE TABLE IF NOT EXISTS active_comps (
  team_id    TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  comp_id    TEXT NOT NULL,
  set_by     TEXT NOT NULL REFERENCES users(id),
  set_at     TEXT NOT NULL,
  PRIMARY KEY (team_id, comp_id)
);
