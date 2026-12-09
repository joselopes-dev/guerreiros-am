import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { validateServerEnvironment } from './server/envConfig.ts';
import { buildIceConfig, inspectIceEnv } from './server/iceConfig.ts';
import { OnlineRoomManager } from './server/roomManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppServerHandle {
  app: express.Express;
  server: http.Server;
  wss: WebSocketServer;
  roomManager: OnlineRoomManager;
  port: number;
  close: () => Promise<void>;
}

function isOriginAllowed(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  allowedOrigins: string[]
): boolean {
  if (!originHeader) return true;
  try {
    const parsedOrigin = new URL(originHeader);
    if (hostHeader && parsedOrigin.host === hostHeader) {
      return true;
    }
    if (allowedOrigins.length === 0) {
      // Same-host allowed above; allow explicit preview hosts only when configured
      return parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1';
    }
    return allowedOrigins.includes(parsedOrigin.origin);
  } catch {
    return false;
  }
}

export async function createAppServer(options?: {
  port?: number;
  withVite?: boolean;
  allowedOrigins?: string[];
  silentStartupLog?: boolean;
}): Promise<AppServerHandle> {
  const startedAt = Date.now();
  const envReport = validateServerEnvironment();
  const port = options?.port ?? envReport.port;
  const allowedOrigins = options?.allowedOrigins ?? envReport.allowedOrigins;

  const distDir = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const hasDistBuild = fs.existsSync(distIndexPath);
  const runningUnderTsx = process.execArgv.some((arg) => arg.includes('tsx'));

  let useVite: boolean;
  if (options?.withVite !== undefined) {
    useVite = options.withVite;
  } else if (envReport.nodeEnv === 'production') {
    useVite = false;
  } else if (!runningUnderTsx && hasDistBuild) {
    // Allows `npm run start` (`node server.ts`) to serve built dist/ cleanly
    useVite = false;
  } else {
    useVite = true;
  }

  if (!useVite && !hasDistBuild) {
    throw new Error(
      'Build de produção não encontrada em dist/index.html. Execute "npm run build" antes de iniciar em produção.'
    );
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Scoped CORS for API routes (never wildcard on restricted origins)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin && isOriginAllowed(origin, host, allowedOrigins)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      if (origin && !isOriginAllowed(origin, host, allowedOrigins)) {
        res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
        return;
      }
      res.status(204).end();
      return;
    }
    next();
  });

  const roomManager = new OnlineRoomManager({
    roomTtlMs: envReport.roomTtlMs,
    disconnectGraceMs: envReport.disconnectGraceMs,
  });

  app.get('/api/health', (_req, res) => {
    const iceDiag = inspectIceEnv();
    res.json({
      ok: true,
      service: 'chefoes-do-amazonas-online',
      mode: useVite ? 'development' : 'production',
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      wsRelayReady: true,
      stunConfigured: iceDiag.stunConfigured,
      turnConfigured: iceDiag.turnConfigured,
      turnMode: iceDiag.turnMode,
      timestamp: Date.now(),
    });
  });

  app.get('/api/online/status', (_req, res) => {
    const iceDiag = inspectIceEnv();
    res.json({
      online: true,
      serverTime: Date.now(),
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      mode: useVite ? 'development' : 'production',
      wsRelayReady: true,
      turnConfigured: iceDiag.turnConfigured,
      turnMode: iceDiag.turnMode,
      stunConfigured: iceDiag.stunConfigured,
      ...roomManager.getStats(),
    });
  });

  app.get('/api/online/ice-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildIceConfig());
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws') {
      const origin = request.headers.origin;
      const host = request.headers.host;
      if (!isOriginAllowed(origin, host, allowedOrigins)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (!useVite) {
      socket.destroy();
    }
  });

  const aliveSockets = new WeakMap<WebSocket, boolean>();
  const heartbeatMs = Math.max(1000, Number(process.env.WS_HEARTBEAT_INTERVAL_MS || 5000));
  const heartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (aliveSockets.get(client) === false) {
        client.terminate();
        continue;
      }
      aliveSockets.set(client, false);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
  }, heartbeatMs);
  heartbeatTimer.unref?.();

  wss.on('connection', (ws: WebSocket) => {
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    const sink = {
      send: (data: string) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(data);
        }
      },
      close: (code?: number, reason?: string) => {
        ws.close(code, reason);
      },
    };

    roomManager.registerSocket(sink);

    ws.on('message', (data) => {
      aliveSockets.set(ws, true);
      const raw = typeof data === 'string' ? data : data.toString('utf8');
      roomManager.handleRawMessage(sink, raw);
    });

    ws.on('close', () => {
      roomManager.unregisterSocket(sink);
    });

    ws.on('error', (err) => {
      console.error('[online-server][ws-error]', err?.message || err);
      roomManager.unregisterSocket(sink);
    });
  });

  if (useVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(distIndexPath);
    });
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[online-server][http-error]', err?.stack || err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'Erro interno no servidor.' });
    }
  });

  if (!options?.silentStartupLog) {
    console.log(
      `[online-server] Config: mode=${useVite ? 'dev-vite' : 'prod-static'} port=${port} stun=${envReport.stunConfigured} turn=${envReport.turnConfigured}(${envReport.turnMode}) roomTtlMs=${envReport.roomTtlMs} graceMs=${envReport.disconnectGraceMs}`
    );
    for (const errMsg of envReport.errors) {
      console.error(`[online-server][env-error] ${errMsg}`);
    }
    for (const warnMsg of envReport.warnings) {
      console.warn(`[online-server][env-warn] ${warnMsg}`);
    }
  }

  return {
    app,
    server,
    wss,
    roomManager,
    port,
    close: async () => {
      clearInterval(heartbeatTimer);
      roomManager.destroy();
      await new Promise<void>((resolve) => {
        wss.close(() => {
          server.close(() => resolve());
        });
      });
    },
  };
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  createAppServer()
    .then((handle) => {
      handle.server.listen(handle.port, '0.0.0.0', () => {
        console.log(`[online-server] Listening on http://0.0.0.0:${handle.port}`);
      });

      const shutdown = (signal: string) => {
        console.log(`[online-server] Shutting down (${signal})...`);
        handle
          .close()
          .then(() => process.exit(0))
          .catch((err) => {
            console.error('[online-server] Shutdown error:', err);
            process.exit(1);
          });
      };

      process.on('SIGTERM', () => shutdown('SIGTERM'));
      process.on('SIGINT', () => shutdown('SIGINT'));
    })
    .catch((err) => {
      console.error('[online-server] Failed to start:', err);
      process.exit(1);
    });
}
