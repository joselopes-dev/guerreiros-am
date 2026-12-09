import crypto from 'node:crypto';
import type { ClientIceConfigResponse, IceServerEntry } from '../src/game/onlineTypes.ts';

const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];

export type TurnCredentialMode = 'none' | 'static' | 'ephemeral';

export interface IceDiagnostics {
  stunUrls: string[];
  turnUrls: string[];
  stunConfigured: boolean;
  turnConfigured: boolean;
  turnMode: TurnCredentialMode;
  turnCredentialTtlSec: number;
  partialTurnConfig: boolean;
}

function parseUrlList(raw: string | undefined, allowedSchemes: string[]): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => {
      if (!entry) return false;
      const lower = entry.toLowerCase();
      return allowedSchemes.some((scheme) => lower.startsWith(`${scheme}:`));
    });
}

export function inspectIceEnv(env: NodeJS.ProcessEnv = process.env): IceDiagnostics {
  const stunUrls =
    env.STUN_URLS !== undefined
      ? parseUrlList(env.STUN_URLS, ['stun', 'stuns'])
      : DEFAULT_STUN_URLS;

  const turnUrls = parseUrlList(env.TURN_URLS, ['turn', 'turns']);
  const turnUsername = env.TURN_USERNAME?.trim() ?? '';
  const turnCredential = env.TURN_CREDENTIAL?.trim() ?? '';
  const turnSharedSecret = env.TURN_SHARED_SECRET?.trim() ?? '';

  const rawTtl = Number(env.TURN_CREDENTIAL_TTL_SEC || 3600);
  const turnCredentialTtlSec =
    Number.isFinite(rawTtl) && rawTtl >= 60 ? Math.min(86_400, Math.floor(rawTtl)) : 3600;

  let turnMode: TurnCredentialMode = 'none';
  if (turnUrls.length > 0 && turnSharedSecret.length > 0) {
    turnMode = 'ephemeral';
  } else if (turnUrls.length > 0 && turnUsername.length > 0 && turnCredential.length > 0) {
    turnMode = 'static';
  }

  const hasAnyTurnField =
    turnUrls.length > 0 ||
    turnUsername.length > 0 ||
    turnCredential.length > 0 ||
    turnSharedSecret.length > 0;
  const partialTurnConfig = hasAnyTurnField && turnMode === 'none';

  return {
    stunUrls,
    turnUrls,
    stunConfigured: stunUrls.length > 0,
    turnConfigured: turnMode !== 'none',
    turnMode,
    turnCredentialTtlSec,
    partialTurnConfig,
  };
}

/**
 * Generates short-lived Coturn REST API HMAC-SHA1 credentials
 * (`use-auth-secret` format) so permanent TURN secrets never leave the server.
 */
export function createEphemeralTurnCredentials(
  sharedSecret: string,
  ttlSec = 3600,
  nowSec = Math.floor(Date.now() / 1000)
): { username: string; credential: string } {
  const expiresAt = nowSec + Math.max(60, Math.floor(ttlSec));
  const username = `${expiresAt}:amazonas`;
  const credential = crypto
    .createHmac('sha1', sharedSecret)
    .update(username)
    .digest('base64');
  return { username, credential };
}

export function buildIceConfig(env: NodeJS.ProcessEnv = process.env): ClientIceConfigResponse {
  const diag = inspectIceEnv(env);
  const iceServers: IceServerEntry[] = [];

  if (diag.stunUrls.length > 0) {
    iceServers.push({ urls: diag.stunUrls });
  }

  if (diag.turnMode === 'ephemeral') {
    const sharedSecret = env.TURN_SHARED_SECRET!.trim();
    const creds = createEphemeralTurnCredentials(sharedSecret, diag.turnCredentialTtlSec);
    iceServers.push({
      urls: diag.turnUrls,
      username: creds.username,
      credential: creds.credential,
    });
  } else if (diag.turnMode === 'static') {
    iceServers.push({
      urls: diag.turnUrls,
      username: env.TURN_USERNAME!.trim(),
      credential: env.TURN_CREDENTIAL!.trim(),
    });
  }

  return {
    iceServers,
    turnConfigured: diag.turnConfigured,
    stunConfigured: diag.stunConfigured,
    wsPath: '/ws',
  };
}
