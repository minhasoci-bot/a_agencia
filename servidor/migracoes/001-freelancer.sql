-- Fase 1, MVP freelancer. Nomes do Documento Mestre (seção 19). Datas em milissegundos UTC.
create table game_profiles (
  id text primary key,
  host_user_id text not null unique,               -- o usuário no graao; nunca vem do navegador
  display_name_snapshot text not null,
  primary_profession text,
  general_xp integer not null default 0 check (general_xp >= 0),
  reputation integer not null default 0 check (reputation >= 0),
  energy integer not null check (energy >= 0),
  energy_updated_at integer not null,
  office_level integer not null default 1 check (office_level >= 1),
  dev_offset_ms integer not null default 0,        -- só o jogo local avança o relógio
  created_at integer not null
);
create table game_player_progression (
  player_id text not null references game_profiles(id),
  track_code text not null,
  xp integer not null default 0 check (xp >= 0),
  primary key (player_id, track_code)
);

-- Carteiras e livro-razão. Toda mudança de saldo tem um lançamento, e lançamento não muda.
create table game_wallets (
  id text primary key,
  owner_type text not null check (owner_type in ('player', 'system')),
  owner_id text not null,
  currency_code text not null default 'credits',
  balance integer not null default 0,
  unique (owner_type, owner_id, currency_code),
  check (owner_type = 'system' or balance >= 0)
);
insert into game_wallets (id, owner_type, owner_id) values ('sistema-emissao', 'system', 'emissao'), ('sistema-consumo', 'system', 'consumo');
create table game_ledger_transactions (
  id text primary key,
  transaction_type text not null,
  source_id text,
  idempotency_key text not null unique,
  description text not null,
  created_by text not null references game_profiles(id),
  created_at integer not null
);
create table game_ledger_entries (
  id integer primary key autoincrement,
  transaction_id text not null references game_ledger_transactions(id),
  wallet_id text not null references game_wallets(id),
  entry_type text not null check (entry_type in ('debit', 'credit')),
  amount integer not null check (amount > 0),
  created_at integer not null
);
create index game_ledger_entries_wallet on game_ledger_entries (wallet_id, id);
create trigger game_ledger_transactions_fixo before update on game_ledger_transactions begin select raise(abort, 'lançamento é imutável'); end;
create trigger game_ledger_transactions_fica before delete on game_ledger_transactions begin select raise(abort, 'lançamento é imutável'); end;
create trigger game_ledger_entries_fixo before update on game_ledger_entries begin select raise(abort, 'lançamento é imutável'); end;
create trigger game_ledger_entries_fica before delete on game_ledger_entries begin select raise(abort, 'lançamento é imutável'); end;

create table game_task_instances (
  id text primary key,
  catalog_task_id text not null,
  player_id text not null references game_profiles(id),
  desk integer not null check (desk >= 0),
  status text not null default 'in_progress' check (status in ('in_progress', 'claimed', 'cancelled')),
  approach text not null,
  started_at integer not null,
  duration_ms integer not null check (duration_ms > 0),
  claimed_at integer,
  quality_score integer check (quality_score between 0 and 100),
  result text not null default '{}',               -- problemas e adiantamentos, em JSON
  created_at integer not null
);
create unique index game_task_instances_mesa on game_task_instances (player_id, desk) where status = 'in_progress';

create table game_player_inventory (
  id text primary key,
  player_id text not null references game_profiles(id),
  item_id text not null,
  acquired_at integer not null
);
create index game_player_inventory_dono on game_player_inventory (player_id);
create table game_office_placements (
  inventory_item_id text primary key references game_player_inventory(id),
  position_x integer not null,
  position_y integer not null,
  rotation integer not null check (rotation in (0, 1))
);

create table game_social_interactions (
  id integer primary key autoincrement,
  actor_player_id text not null references game_profiles(id),
  target text not null,
  interaction_type text not null,
  idempotency_key text not null unique,
  created_at integer not null
);
create table game_audit_logs (
  id integer primary key autoincrement,
  player_id text not null references game_profiles(id),
  type text not null,
  text text,                                       -- a frase do diário; vazia, não aparece para quem joga
  data text not null default '{}',
  created_at integer not null
);
create index game_audit_logs_dono on game_audit_logs (player_id, type, id);

-- A resposta de cada jogada, para repetir a resposta sem repetir a jogada.
create table game_requests (
  player_id text not null references game_profiles(id),
  idempotency_key text not null,
  command text not null,
  response text not null,
  created_at integer not null,
  primary key (player_id, idempotency_key)
);
create table game_sessions (
  token_hash text primary key,
  player_id text not null references game_profiles(id),
  expires_at integer not null
);
