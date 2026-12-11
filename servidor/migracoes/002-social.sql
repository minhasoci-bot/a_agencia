-- Fase 2, social. Visitas, recados, avisos, bloqueios, denúncias e conquistas. Datas em milissegundos UTC.
alter table game_profiles add column public_office integer not null default 1 check (public_office in (0, 1));
create index game_social_interactions_quem on game_social_interactions (actor_player_id, interaction_type, created_at);
create index game_social_interactions_alvo on game_social_interactions (target, interaction_type, created_at);

-- Recados deixados no escritório de outro jogador. Apagar só esconde.
create table game_notes (
  id text primary key,
  author_player_id text not null references game_profiles(id),
  office_player_id text not null references game_profiles(id),
  text text not null check (length(text) between 1 and 400),
  created_at integer not null,
  removed_at integer
);
create index game_notes_escritorio on game_notes (office_player_id, created_at);
create index game_notes_autor on game_notes (author_player_id, created_at);

-- Avisos para quem joga: alguém ajudou, visitou, deixou recado; uma conquista nova.
create table game_notifications (
  id integer primary key autoincrement,
  player_id text not null references game_profiles(id),
  type text not null,
  text text not null,
  data text not null default '{}',
  read_at integer,
  created_at integer not null
);
create index game_notifications_dono on game_notifications (player_id, id);

create table game_blocks (
  player_id text not null references game_profiles(id),
  blocked_player_id text not null references game_profiles(id),
  created_at integer not null,
  primary key (player_id, blocked_player_id)
);

create table game_reports (
  id integer primary key autoincrement,
  reporter_player_id text not null references game_profiles(id),
  target_player_id text not null references game_profiles(id),
  reason text not null check (reason in ('spam', 'ofensivo', 'nome', 'outro')),
  note_id text references game_notes(id),
  idempotency_key text not null unique,
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at integer not null
);

create table game_player_achievements (
  player_id text not null references game_profiles(id),
  achievement_code text not null,
  unlocked_at integer not null,
  primary key (player_id, achievement_code)
);
