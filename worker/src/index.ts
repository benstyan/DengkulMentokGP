/* ============================================================================
   Dengkul Mentok GP — Cloudflare Worker (Fase 10)
   - RaceRoomDO : Durable Object relay WebSocket latensi rendah per room
                  (PC layar ↔ HP controller). Siap dikembangkan ke multiplayer
                  balapan: tiap room bisa menyimpan state balapan di storage.
   - /assets/*  : membaca file dari binding R2 ASSETS_BUCKET (.glb, KTX2/PNG 4K,
                  MP3/OGG, JSON manifest) dengan Content-Type akurat + cache panjang.
   - CORS       : aman; batasi origin lewat var ALLOWED_ORIGINS (pisahkan koma).
   Deploy: lihat docs/FASE10-VERIFIKASI.md atau jalankan `wrangler deploy`.
   ============================================================================ */

export interface Env {
  ROOMS: DurableObjectNamespace;
  ASSETS_BUCKET?: R2Bucket;
  /** Origin yang diizinkan, pisahkan koma. Kosong = izinkan semua (mode dev). */
  ALLOWED_ORIGINS?: string;
  /** Maksimum koneksi per room (default 8: 1 PC + beberapa HP/penonton). */
  ROOM_MAX_CLIENTS?: string;
}

const ROOM_ID_RE = /^[A-Z0-9]{4,6}$/;
const MAX_MESSAGE_BYTES = 4096;
const MAX_MESSAGE_RATE = 180;          // pesan/detik per koneksi (anti-flood)
const IDLE_TIMEOUT_MS = 45_000;

/* ------------------------------- helpers ---------------------------------- */

function json(data: unknown, status = 200, extra: HeadersInit = {}): Response {
  const headers = new Headers(extra);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(data), { status, headers });
}

function splitOrigins(env: Env): string[] {
  return String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function corsHeaders(request: Request, env: Env): HeadersInit {
  const origin = request.headers.get('Origin') || '';
  const allowed = splitOrigins(env);
  let allow = '*';
  if (allowed.length > 0) allow = allowed.includes(origin) ? origin : '';
  const h: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range, If-None-Match',
    'Access-Control-Expose-Headers': 'ETag, Content-Length, Content-Range, Cache-Control',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
  if (allow) h['Access-Control-Allow-Origin'] = allow;
  return h;
}

function originAllowed(request: Request, env: Env): boolean {
  const allowed = splitOrigins(env);
  if (allowed.length === 0) return true;
  const origin = request.headers.get('Origin') || '';
  return allowed.includes(origin);
}

function mimeFor(key: string): string {
  const k = key.toLowerCase();
  if (k.endsWith('.glb')) return 'model/gltf-binary';
  if (k.endsWith('.gltf')) return 'model/gltf+json';
  if (k.endsWith('.ktx2')) return 'image/ktx2';
  if (k.endsWith('.png')) return 'image/png';
  if (k.endsWith('.jpg') || k.endsWith('.jpeg')) return 'image/jpeg';
  if (k.endsWith('.webp')) return 'image/webp';
  if (k.endsWith('.hdr')) return 'image/vnd.radiance';
  if (k.endsWith('.exr')) return 'image/x-exr';
  if (k.endsWith('.mp3')) return 'audio/mpeg';
  if (k.endsWith('.ogg') || k.endsWith('.oga')) return 'audio/ogg';
  if (k.endsWith('.wav')) return 'audio/wav';
  if (k.endsWith('.json')) return 'application/json; charset=utf-8';
  if (k.endsWith('.bin')) return 'application/octet-stream';
  if (k.endsWith('.js') || k.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
  if (k.endsWith('.css')) return 'text/css; charset=utf-8';
  if (k.endsWith('.svg')) return 'image/svg+xml';
  if (k.endsWith('.txt') || k.endsWith('.md')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

/* ============================================================================
   RaceRoomDO — 1 Durable Object = 1 room relay (PC ↔ HP)
   Protokol JSON (ringan, artinya bebas dikembangkan):
     { type:'hello', role:'host'|'controller', ts }
     { type:'state', steer:-1..1, throttle:0|1, brake:0|1, boost:0|1 }
     { type:'action', action:'jump'|'horn'|'camera'|'pause' }
     { type:'ping', t } / { type:'pong', t }
   Server hanya memvalidasi bentuk pesan lalu broadcast ke klien lain di room.
   ========================================================================== */
export class RaceRoomDO {
  private clients = new Map<WebSocket, { role: string; connectedAt: number; lastSeen: number; rateStart: number; rateCount: number }>();
  private state: DurableObjectState;
  private env: Env;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      return json({ ok: true, service: 'race-room-do', clients: this.clients.size, hint: 'WebSocket upgrade required' }, 200, { 'Access-Control-Allow-Origin': '*' });
    }
    const maxClients = Math.max(2, Math.min(32, Number(this.env.ROOM_MAX_CLIENTS || 8)));
    if (this.clients.size >= maxClients) {
      return json({ error: 'room_full', max: maxClients }, 503, { 'Access-Control-Allow-Origin': '*' });
    }

    const url = new URL(request.url);
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'controller';
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const now = Date.now();
    this.clients.set(server, { role, connectedAt: now, lastSeen: now, rateStart: now, rateCount: 0 });
    this.broadcast({ type: 'presence', clients: this.clients.size, roles: this.roleList() }, server);

    server.addEventListener('message', (event: MessageEvent) => this.onMessage(server, event));
    server.addEventListener('close', () => { this.clients.delete(server); this.notifyPresence(); });
    server.addEventListener('error', () => {
      this.clients.delete(server);
      try { server.close(1011, 'error'); } catch (e) { /* ignore */ }
      this.notifyPresence();
    });

    // alarm pembersihan koneksi mati / idle (bukan ping-pong aplikasi)
    try { await this.state.storage.setAlarm(Date.now() + IDLE_TIMEOUT_MS); } catch (e) { /* ignore */ }

    return new Response(null, { status: 101, webSocket: client });
  }

  private roleList(): string[] {
    const out: string[] = [];
    for (const meta of this.clients.values()) out.push(meta.role);
    return out;
  }

  private notifyPresence(): void {
    this.broadcast({ type: 'presence', clients: this.clients.size, roles: this.roleList() });
  }

  private onMessage(ws: WebSocket, event: MessageEvent): void {
    const meta = this.clients.get(ws);
    if (!meta) return;
    const now = Date.now();
    meta.lastSeen = now;

    // rate limit sederhana per koneksi (jendela 1 detik)
    if (now - meta.rateStart > 1000) { meta.rateStart = now; meta.rateCount = 0; }
    if (++meta.rateCount > MAX_MESSAGE_RATE) {
      try { ws.close(1008, 'rate_limit'); } catch (e) { /* ignore */ }
      this.clients.delete(ws);
      return;
    }

    const data = event.data;
    if (typeof data !== 'string' || data.length > MAX_MESSAGE_BYTES) return;
    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(data);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      msg = parsed as Record<string, unknown>;
    } catch (e) { return; }

    const type = typeof msg.type === 'string' ? msg.type : '';
    if (!type) return;

    // Validasi ringan: hanya tipe yang dikenal yang diteruskan.
    const allowed = new Set([
      'hello', 'state', 'steer', 'throttle', 'brake', 'boost', 'action',
      'jump', 'horn', 'camera', 'pause', 'ping', 'pong', 'bye'
    ]);
    if (!allowed.has(type)) return;

    // Selalu relay ke klien lain di room (bukan pengirim).
    this.broadcast(msg, ws);

    if (type === 'bye') {
      try { ws.close(1000, 'bye'); } catch (e) { /* ignore */ }
      this.clients.delete(ws);
      this.notifyPresence();
    }
  }

  private broadcast(payload: unknown, except?: WebSocket): void {
    let text: string;
    try { text = JSON.stringify(payload); } catch (e) { return; }
    for (const ws of this.clients.keys()) {
      if (ws === except) continue;
      try { ws.send(text); } catch (e) { this.clients.delete(ws); }
    }
  }

  /** Bersihkan koneksi yang tidak pernah mengirim apa pun (HP ditutup mendadak, dsb). */
  async alarm(): Promise<void> {
    const now = Date.now();
    for (const [ws, meta] of [...this.clients.entries()]) {
      if (now - meta.lastSeen > IDLE_TIMEOUT_MS) {
        try { ws.close(1011, 'idle_timeout'); } catch (e) { /* ignore */ }
        this.clients.delete(ws);
      }
    }
    this.notifyPresence();
    if (this.clients.size > 0) {
      try { await this.state.storage.setAlarm(Date.now() + IDLE_TIMEOUT_MS); } catch (e) { /* ignore */ }
    }
  }
}

/* ============================================================================
   ASSETS R2 — /assets/<path>
   Contoh: /assets/models/warung.glb, /assets/textures/asphalt_4k.ktx2,
           /assets/audio/song.ogg, /assets/manifest.json
   ========================================================================== */
async function handleAsset(request: Request, env: Env, url: URL, cors: HeadersInit): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'method_not_allowed' }, 405, cors);
  }
  const bucket = env.ASSETS_BUCKET;
  if (!bucket) return json({ error: 'r2_bucket_not_bound', hint: 'Tambahkan binding ASSETS_BUCKET di wrangler.toml' }, 503, cors);

  let key: string;
  try {
    key = decodeURIComponent(url.pathname.slice('/assets/'.length));
  } catch (e) {
    return json({ error: 'bad_path' }, 400, cors);
  }
  if (!key || key.startsWith('/') || key.includes('..') || key.includes('\\')) {
    return json({ error: 'bad_path' }, 400, cors);
  }

  const object = await bucket.get(key);
  if (!object) return json({ error: 'not_found', key }, 404, cors);

  const headers = new Headers(cors);
  headers.set('Content-Type', mimeFor(key) || (object.httpMetadata && object.httpMetadata.contentType) || 'application/octet-stream');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (object.size !== undefined) headers.set('Content-Length', String(object.size));

  if (request.headers.get('If-None-Match') === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(object.body, { status: 200, headers });
}

/* ============================================================================
   WORKER ENTRY — routing
   ========================================================================== */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/' || url.pathname === '/health') {
      return json({ ok: true, service: 'dengkul-mentok-gp-relay', phase: 10, assets: !!env.ASSETS_BUCKET }, 200, cors);
    }

    // WebSocket relay: /room/<KODE>?role=host|controller
    if (url.pathname.startsWith('/room/')) {
      const room = decodeURIComponent(url.pathname.slice('/room/'.length)).toUpperCase();
      if (!ROOM_ID_RE.test(room)) return json({ error: 'invalid_room', hint: '4-6 huruf/angka' }, 400, cors);
      if (!originAllowed(request, env)) return json({ error: 'forbidden_origin' }, 403, cors);
      const id = env.ROOMS.idFromName(room);
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }

    if (url.pathname.startsWith('/assets/')) {
      return handleAsset(request, env, url, cors);
    }

    return json({ error: 'not_found' }, 404, cors);
  }
};
