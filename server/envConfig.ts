import { inspectIceEnv, type TurnCredentialMode } from './iceConfig.ts';

export interface ServerEnvReport {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  appUrl: string | null;
  allowedOrigins: string[];
  roomTtlMs: number;
  disconnectGraceMs: number;
  stunConfigured: boolean;
  turnConfigured: boolean;
  turnMode: TurnCredentialMode;
  warnings: string[];
  errors: string[];
}

function parseOrigins(raw: string | undefined, appUrl: string | null): string[] {
  const set = new Set<string>();
  if (raw) {
    for (const part of raw.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        const u = new URL(trimmed);
        if (u.protocol === 'http:' || u.protocol === 'https:') {
          set.add(u.origin);
        }
      } catch {
        // ignore invalid origin syntax; handled in validator below
      }
    }
  }
  if (appUrl) {
    try {
      set.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL; reported in errors
    }
  }
  return Array.from(set);
}

export function validateServerEnvironment(
  env: NodeJS.ProcessEnv = process.env
): ServerEnvReport {
  const warnings: string[] = [];
  const errors: string[] = [];

  const rawNodeEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  const nodeEnv: 'development' | 'production' | 'test' =
    rawNodeEnv === 'production'
      ? 'production'
      : rawNodeEnv === 'test'
        ? 'test'
        : 'development';

  const rawPort = env.PORT !== undefined ? Number(env.PORT) : 3000;
  const port = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 3000;
  if (env.PORT !== undefined && (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535)) {
    errors.push(`PORT inválida ("${env.PORT}"). Usando porta padrão 3000.`);
  }

  let appUrl: string | null = null;
  if (env.APP_URL && env.APP_URL.trim() && env.APP_URL !== 'MY_APP_URL') {
    try {
      const parsed = new URL(env.APP_URL.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        appUrl = parsed.origin;
      } else {
        warnings.push(`APP_URL deve usar http:// ou https:// (recebido: "${env.APP_URL}").`);
      }
    } catch {
      warnings.push(`APP_URL inválida ("${env.APP_URL}").`);
    }
  } else if (nodeEnv === 'production') {
    warnings.push('APP_URL não configurada; links compartilhados usarão o domínio da requisição.');
  }

  if (env.ALLOWED_ORIGINS) {
    for (const part of env.ALLOWED_ORIGINS.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          warnings.push(`ALLOWED_ORIGINS contém esquema inválido: "${trimmed}".`);
        }
      } catch {
        warnings.push(`ALLOWED_ORIGINS contém URL inválida: "${trimmed}".`);
      }
    }
  }

  const rawTtl = Number(env.ONLINE_ROOM_TTL_MS || 900_000);
  const roomTtlMs = Number.isFinite(rawTtl) && rawTtl >= 30_000 ? rawTtl : 900_000;
  if (env.ONLINE_ROOM_TTL_MS && (!Number.isFinite(rawTtl) || rawTtl < 30_000)) {
    warnings.push('ONLINE_ROOM_TTL_MS inválido ou menor que 30000ms; usando 900000ms (15 min).');
  }

  const rawGrace = Number(env.ONLINE_DISCONNECT_GRACE_MS || 25_000);
  const disconnectGraceMs = Number.isFinite(rawGrace) && rawGrace >= 3_000 ? rawGrace : 25_000;
  if (env.ONLINE_DISCONNECT_GRACE_MS && (!Number.isFinite(rawGrace) || rawGrace < 3_000)) {
    warnings.push('ONLINE_DISCONNECT_GRACE_MS inválido ou menor que 3000ms; usando 25000ms.');
  }

  const ice = inspectIceEnv(env);
  if (!ice.stunConfigured) {
    warnings.push('STUN não configurado: descoberta P2P direta pode falhar atrás de NAT.');
  }
  if (ice.partialTurnConfig) {
    warnings.push(
      'Configuração TURN incompleta: informe TURN_URLS + TURN_SHARED_SECRET (Coturn) ou TURN_URLS + TURN_USERNAME + TURN_CREDENTIAL.'
    );
  } else if (!ice.turnConfigured) {
    warnings.push(
      'TURN não configurado (turnConfigured=false): o jogo continuará funcionando com fallback automático via Relay WebSocket (/ws).'
    );
  }

  return {
    nodeEnv,
    port,
    appUrl,
    allowedOrigins: parseOrigins(env.ALLOWED_ORIGINS, appUrl),
    roomTtlMs,
    disconnectGraceMs,
    stunConfigured: ice.stunConfigured,
    turnConfigured: ice.turnConfigured,
    turnMode: ice.turnMode,
    warnings,
    errors,
  };
}
