/**
 * Rotas HTTP da pirâmide rasterizada do mundo (spec 044 FR-002).
 * Tiles públicos com cache longo (dependem só da semente e regras do mundo).
 */
import type { FastifyInstance } from 'fastify';
import type { WorldTileCache } from '../tiles/world-tile-cache';

type TileParams = { z: string; x: string; y: string };

export function registerTileRoutes(app: FastifyInstance, tiles: WorldTileCache): void {
  app.get('/v1/world/tiles/meta', async (_request, reply) =>
    reply.header('cache-control', 'public, max-age=3600').send(tiles.meta()),
  );

  app.get<{ Params: TileParams }>('/v1/world/tiles/:z/:x/:y', async (request, reply) => {
    const z = Number(request.params.z);
    const x = Number(request.params.x);
    const yRaw = request.params.y.replace(/\.png$/i, '');
    const y = Number(yRaw);
    const png = tiles.getTile(z, x, y);
    if (!png) return reply.code(404).send({ error: 'TILE_NOT_FOUND' });
    return reply
      .header('content-type', 'image/png')
      .header('cache-control', 'public, max-age=86400')
      .send(png);
  });
}
