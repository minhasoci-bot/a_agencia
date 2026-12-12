// Aplica as migrações que faltam no banco de DATABASE_URL (ou no PGlite local, sem ela).
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir } from '../servidor/banco.mjs';

const destino = process.env.DATABASE_URL || join(fileURLToPath(new URL('../', import.meta.url)), 'dados', 'pglite');
const banco = abrir(destino);
console.log('Migrações em dia:', banco.prepare('select name from game_migrations order by name').all().map(m => m.name).join(', '));
banco.close();
