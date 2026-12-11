-- Fase 3, agências. Fundação, caixa da agência, cargos, departamentos, vagas, candidaturas, propostas e salários.
-- Datas em milissegundos UTC. Os cargos e as permissões ficam em config.agencias.cargos, iguais para todas as agências.

-- A carteira passa a ter dono do tipo agência. O SQLite não muda um check: a tabela é refeita com os mesmos dados.
create table game_wallets_nova (
  id text primary key,
  owner_type text not null check (owner_type in ('player', 'agency', 'system')),
  owner_id text not null,
  currency_code text not null default 'credits',
  balance integer not null default 0,
  unique (owner_type, owner_id, currency_code),
  check (owner_type = 'system' or balance >= 0)
);
insert into game_wallets_nova (id, owner_type, owner_id, currency_code, balance) select id, owner_type, owner_id, currency_code, balance from game_wallets;
drop table game_wallets;
alter table game_wallets_nova rename to game_wallets;

-- Quem não quer receber propostas de agência desliga aqui.
alter table game_profiles add column open_to_offers integer not null default 1 check (open_to_offers in (0, 1));

create table game_agencies (
  id text primary key,
  owner_player_id text not null references game_profiles(id),
  name text not null,
  slug text not null unique,
  description text not null default '',
  agency_type text not null,
  level integer not null default 1 check (level >= 1),
  reputation integer not null default 0 check (reputation >= 0),
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at integer not null,
  closed_at integer
);
-- Uma agência ativa por dono.
create unique index game_agencies_dono on game_agencies (owner_player_id) where status = 'active';

create table game_agency_departments (
  id text primary key,
  agency_id text not null references game_agencies(id),
  department_type text not null,
  created_at integer not null,
  unique (agency_id, department_type)
);

-- O vínculo. paid_until: até quando o salário já foi pago. late_since: desde quando a agência está devendo.
create table game_agency_members (
  id text primary key,
  agency_id text not null references game_agencies(id),
  player_id text not null references game_profiles(id),
  position_code text not null,
  department_id text references game_agency_departments(id),
  status text not null default 'active' check (status in ('active', 'left', 'removed', 'closed')),
  salary integer not null default 0 check (salary >= 0),
  joined_at integer not null,
  paid_until integer not null,
  late_since integer,
  left_at integer,
  ended_by text references game_profiles(id)
);
-- Um vínculo ativo por jogador, nesta fase.
create unique index game_agency_members_um on game_agency_members (player_id) where status = 'active';
create index game_agency_members_agencia on game_agency_members (agency_id, status);

create table game_agency_jobs (
  id text primary key,
  agency_id text not null references game_agencies(id),
  title text not null,
  profession text not null,
  position_code text not null,
  salary integer not null check (salary >= 0),
  min_level integer not null default 1 check (min_level >= 1),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_by text not null references game_profiles(id),
  created_at integer not null,
  expires_at integer not null
);
create index game_agency_jobs_abertas on game_agency_jobs (status, expires_at);

create table game_agency_applications (
  id text primary key,
  job_id text not null references game_agency_jobs(id),
  player_id text not null references game_profiles(id),
  message text not null default '',
  status text not null default 'pending' check (status in ('pending', 'offered', 'rejected', 'withdrawn')),
  created_at integer not null,
  unique (job_id, player_id)
);

-- A proposta só vira vínculo com o aceite de quem recebe.
create table game_agency_offers (
  id text primary key,
  agency_id text not null references game_agencies(id),
  player_id text not null references game_profiles(id),
  job_id text references game_agency_jobs(id),
  position_code text not null,
  salary integer not null check (salary >= 0),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_by text not null references game_profiles(id),
  created_at integer not null,
  expires_at integer not null,
  responded_at integer
);
create index game_agency_offers_para on game_agency_offers (player_id, status);
create unique index game_agency_offers_uma on game_agency_offers (agency_id, player_id) where status = 'pending';
