-- O visual de cada jogador, montado no provador. JSON com as peças e as cores (veja config.visual). Nulo: ainda não montou.
alter table game_profiles add column look text;
