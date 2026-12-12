-- Fase 4, contratos coletivos. O catálogo fica em config.contratos; aqui ficam os contratos que as agências aceitaram,
-- as etapas entregues a cada pessoa (da equipe ou de fora, a terceirização) e a avaliação do cliente.

-- Onde fica o pagamento combinado com quem é de fora, até a etapa ficar pronta.
insert into game_wallets (id, owner_type, owner_id) values ('sistema-reserva', 'system', 'reserva');

create table game_contract_instances (
  id text primary key,
  agency_id text not null references game_agencies(id),
  catalog_contract_id text not null,
  -- A oferta do mercado que virou este contrato. A mesma oferta não é aceita duas vezes.
  offer_key text not null,
  client_name text not null,
  value integer not null check (value > 0),
  status text not null default 'active' check (status in ('active', 'delivered', 'abandoned')),
  accepted_by text not null references game_profiles(id),
  accepted_at integer not null,
  deadline_at integer not null,
  delivered_at integer,
  paid_amount integer,
  unique (agency_id, offer_key)
);
create index game_contract_instances_agencia on game_contract_instances (agency_id, status);

-- Uma etapa nas mãos de alguém. external: gente de fora da agência, paga com fee, que fica reservado até a entrega.
create table game_project_assignments (
  id text primary key,
  contract_id text not null references game_contract_instances(id),
  stage_code text not null,
  player_id text not null references game_profiles(id),
  external integer not null default 0 check (external in (0, 1)),
  fee integer not null default 0 check (fee >= 0),
  status text not null check (status in ('invited', 'assigned', 'doing', 'done', 'declined', 'cancelled', 'released')),
  assigned_by text not null references game_profiles(id),
  assigned_at integer not null,
  started_at integer,
  completed_at integer
);
-- Cada etapa tem no máximo uma pessoa de cada vez.
create unique index game_project_assignments_etapa on game_project_assignments (contract_id, stage_code) where status in ('invited', 'assigned', 'doing', 'done');
create index game_project_assignments_quem on game_project_assignments (player_id, status);

create table game_contract_reviews (
  id text primary key,
  contract_id text not null unique references game_contract_instances(id),
  reviewer_type text not null default 'client',
  score integer not null check (score between 1 and 5),
  feedback text not null default '{}',
  created_at integer not null
);
