import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { URL } from 'node:url';
import { DomainError } from '../src/domain/rules.ts';
import type {
  AnimalFilterPreset,
  CreateAnimalInput,
  CreateMantimentoInput,
  CreateVoluntarioInput,
} from '../src/domain/types.ts';
import { SqliteSoprapRepository } from './sqliteRepo.ts';

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export function createSoprapServer(repo: SqliteSoprapRepository): http.Server {
  return http.createServer(async (req, res) => {
    if (!req.url || !req.method) {
      sendJson(res, 400, { error: 'Requisição inválida.' });
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url, 'http://localhost');
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

    try {
      // Health check
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          status: 'ok',
          engine: 'node:sqlite',
          service: 'soprap-gestao-ong-api',
        });
        return;
      }

      // Dashboard analytics
      if (req.method === 'GET' && pathname === '/api/dashboard') {
        sendJson(res, 200, repo.getDashboard());
        return;
      }

      // Reset demo database
      if (req.method === 'POST' && pathname === '/api/reset') {
        repo.resetToSeed();
        sendJson(res, 200, { ok: true, dashboard: repo.getDashboard() });
        return;
      }

      // Volunteers collection
      if (req.method === 'GET' && pathname === '/api/volunteers') {
        sendJson(res, 200, repo.listVoluntarios());
        return;
      }

      if (req.method === 'POST' && pathname === '/api/volunteers') {
        const body = await readJsonBody<CreateVoluntarioInput>(req);
        const created = repo.createVoluntario(body);
        sendJson(res, 201, created);
        return;
      }

      const volToggleMatch = pathname.match(/^\/api\/volunteers\/(\d+)\/toggle$/);
      if (req.method === 'PATCH' && volToggleMatch) {
        const updated = repo.toggleVoluntarioAtivo(Number(volToggleMatch[1]));
        sendJson(res, 200, updated);
        return;
      }

      // Animals collection
      if (req.method === 'GET' && pathname === '/api/animals') {
        const preset = (parsedUrl.searchParams.get('preset') || 'todos') as AnimalFilterPreset;
        const search = parsedUrl.searchParams.get('search') || '';
        const volIdParam = parsedUrl.searchParams.get('voluntario_id');
        const voluntarioId = volIdParam ? Number(volIdParam) : undefined;
        sendJson(res, 200, repo.listAnimais(preset, search, voluntarioId));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/animals') {
        const body = await readJsonBody<CreateAnimalInput>(req);
        const created = repo.createAnimal(body);
        sendJson(res, 201, created);
        return;
      }

      const adoptMatch = pathname.match(/^\/api\/animals\/(\d+)\/adopt$/);
      if (req.method === 'POST' && adoptMatch) {
        const body = await readJsonBody<{ data_adocao?: string }>(req);
        const updated = repo.registrarAdocao(Number(adoptMatch[1]), body.data_adocao);
        sendJson(res, 200, updated);
        return;
      }

      const neuterMatch = pathname.match(/^\/api\/animals\/(\d+)\/neuter$/);
      if (req.method === 'POST' && neuterMatch) {
        const updated = repo.marcarCastracao(Number(neuterMatch[1]));
        sendJson(res, 200, updated);
        return;
      }

      const animalDeleteMatch = pathname.match(/^\/api\/animals\/(\d+)$/);
      if (req.method === 'DELETE' && animalDeleteMatch) {
        repo.deleteAnimal(Number(animalDeleteMatch[1]));
        sendJson(res, 200, { ok: true });
        return;
      }

      // Supplies collection
      if (req.method === 'GET' && pathname === '/api/supplies') {
        const volIdParam = parsedUrl.searchParams.get('voluntario_id');
        const voluntarioId = volIdParam ? Number(volIdParam) : undefined;
        sendJson(res, 200, repo.listMantimentos(voluntarioId));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/supplies') {
        const body = await readJsonBody<CreateMantimentoInput>(req);
        const created = repo.createMantimento(body);
        sendJson(res, 201, created);
        return;
      }

      const supplyDeleteMatch = pathname.match(/^\/api\/supplies\/(\d+)$/);
      if (req.method === 'DELETE' && supplyDeleteMatch) {
        repo.deleteMantimento(Number(supplyDeleteMatch[1]));
        sendJson(res, 200, { ok: true });
        return;
      }

      sendJson(res, 404, { error: `Rota não encontrada: ${req.method} ${pathname}` });
    } catch (err) {
      if (err instanceof DomainError) {
        sendJson(res, err.status, { error: err.message, code: err.code });
        return;
      }
      if (err instanceof SyntaxError) {
        sendJson(res, 400, { error: 'Payload JSON malformado.' });
        return;
      }
      const message = err instanceof Error ? err.message : 'Erro interno inesperado.';
      sendJson(res, 500, { error: message });
    }
  });
}
