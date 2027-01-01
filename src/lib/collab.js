import * as Y from 'yjs';
import Peer from 'peerjs';

const COLORS = [
  '#10b981', // emerald
  '#0ea5e9', // sky
  '#f59e0b', // amber
  '#ec4899', // pink
  '#8b5cf6', // violet
  '#f97316', // orange
];

function randomColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

export function generateRoomId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function hostIdForRoom(roomId) {
  return `texfolio-room-${roomId.toLowerCase().replace(/[^a-z0-9-]/g, '')}`;
}

/**
 * Zero-backend Yjs CRDT + PeerJS WebRTC Collaboration Manager.
 *
 * Topology: Star hub via deterministic room host Peer ID.
 * - First peer claims `texfolio-room-<ROOM_ID>`.
 * - Subsequent peers connect to the host; host relays Yjs updates, presence cursors,
 *   and chat messages across all connected peers in real time.
 * - Works offline seamlessly: local Y.Doc edits stay intact and sync upon reconnect.
 */
export class CollabSession {
  constructor({
    roomId,
    displayName,
    initialContent = '',
    onStatus,
    onPeers,
    onRemoteContent,
    onChatMessages,
  }) {
    this.roomId = roomId;
    this.displayName = displayName || `Writer-${Math.floor(100 + Math.random() * 899)}`;
    this.color = randomColor();
    this.clientId = `peer_${Math.random().toString(36).slice(2, 9)}`;
    this.hostId = hostIdForRoom(roomId);
    this.isHost = false;

    this.onStatus = onStatus || (() => {});
    this.onPeers = onPeers || (() => {});
    this.onRemoteContent = onRemoteContent || (() => {});
    this.onChatMessages = onChatMessages || (() => {});

    this.doc = new Y.Doc();
    this.yText = this.doc.getText('content');
    this.yChat = this.doc.getArray('chat');
    this.initialContent = initialContent;

    this.peer = null;
    this.connections = new Map();
    this.remotePeers = new Map();
    this.localCursor = { line: 1, col: 1, pos: 0 };
    this.destroyed = false;

    this._bindDocListeners();
  }

  _bindDocListeners() {
    this.doc.on('update', (update, origin) => {
      if (origin !== 'remote') {
        this._broadcast({
          type: 'yjs-update',
          update: Array.from(update),
        });
      }
      if (origin === 'remote' || origin === 'sync') {
        this.onRemoteContent(this.yText.toString());
      }
    });

    this.yChat.observe(() => {
      this.onChatMessages(this.yChat.toArray());
    });
  }

  _emitPeers() {
    const now = Date.now();
    // Prune stale presence older than 30s
    for (const [cid, p] of this.remotePeers.entries()) {
      if (now - (p.updatedAt || 0) > 30000) this.remotePeers.delete(cid);
    }
    this.onPeers(Array.from(this.remotePeers.values()));
  }

  _broadcast(payload, exceptConnId = null) {
    for (const [id, conn] of this.connections.entries()) {
      if (id === exceptConnId) continue;
      if (conn.open) {
        try {
          conn.send(payload);
        } catch {
          // ignore closed socket
        }
      }
    }
  }

  _setupConnection(conn) {
    const cid = conn.peer;
    this.connections.set(cid, conn);

    conn.on('open', () => {
      // Send full Yjs state on connect so new peer catches up immediately
      const state = Y.encodeStateAsUpdate(this.doc);
      conn.send({ type: 'yjs-sync', update: Array.from(state) });
      conn.send({
        type: 'presence',
        peer: {
          id: this.clientId,
          name: this.displayName,
          color: this.color,
          ...this.localCursor,
          updatedAt: Date.now(),
        },
      });
      this.onStatus(this.isHost ? 'hosting' : 'connected', this.connections.size);
    });

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'yjs-sync' && Array.isArray(msg.update)) {
        Y.applyUpdate(this.doc, new Uint8Array(msg.update), 'sync');
      } else if (msg.type === 'yjs-update' && Array.isArray(msg.update)) {
        const bytes = new Uint8Array(msg.update);
        Y.applyUpdate(this.doc, bytes, 'remote');
        if (this.isHost) {
          this._broadcast(msg, cid);
        }
      } else if (msg.type === 'presence' && msg.peer?.id) {
        this.remotePeers.set(msg.peer.id, { ...msg.peer, updatedAt: Date.now() });
        this._emitPeers();
        if (this.isHost) {
          this._broadcast(msg, cid);
        }
      } else if (msg.type === 'presence-leave' && msg.peerId) {
        this.remotePeers.delete(msg.peerId);
        this._emitPeers();
        if (this.isHost) {
          this._broadcast(msg, cid);
        }
      }
    });

    const onDisconnect = () => {
      this.connections.delete(cid);
      this.onStatus(this.isHost ? 'hosting' : 'reconnecting', this.connections.size);
      this._emitPeers();
    };

    conn.on('close', onDisconnect);
    conn.on('error', onDisconnect);
  }

  start() {
    this.onStatus('connecting', 0);

    // Attempt to claim host peer ID first; if already taken, join as guest!
    const tryHost = new Peer(this.hostId);

    tryHost.on('open', () => {
      if (this.destroyed) {
        tryHost.destroy();
        return;
      }
      this.peer = tryHost;
      this.isHost = true;
      // Seed Y.Text with host's current editor text
      if (this.yText.length === 0 && this.initialContent) {
        this.doc.transact(() => {
          this.yText.insert(0, this.initialContent);
        }, 'local-init');
      }
      this.onStatus('hosting', 0);
      this.heartbeatTimer = setInterval(() => this.broadcastPresence(), 4000);
    });

    tryHost.on('connection', (conn) => {
      this._setupConnection(conn);
    });

    tryHost.on('error', (err) => {
      if (this.destroyed) return;
      if (err?.type === 'unavailable-id') {
        // Room already exists — join as guest!
        tryHost.destroy();
        this._joinAsGuest();
      } else {
        this.onStatus('offline', 0);
      }
    });
  }

  _joinAsGuest() {
    const guest = new Peer();
    this.peer = guest;
    this.isHost = false;

    guest.on('open', () => {
      if (this.destroyed) {
        guest.destroy();
        return;
      }
      const conn = guest.connect(this.hostId, { reliable: true });
      this._setupConnection(conn);
      this.heartbeatTimer = setInterval(() => this.broadcastPresence(), 4000);
    });

    guest.on('error', () => {
      if (!this.destroyed) {
        this.onStatus('offline', 0);
      }
    });
  }

  /** Apply local editor text changes minimally into Y.Text CRDT */
  applyLocalText(nextText = '') {
    const current = this.yText.toString();
    if (current === nextText) return;

    // Minimal common prefix/suffix delta so concurrent remote edits merge cleanly!
    let start = 0;
    const minLen = Math.min(current.length, nextText.length);
    while (start < minLen && current[start] === nextText[start]) start += 1;

    let endCur = current.length;
    let endNext = nextText.length;
    while (endCur > start && endNext > start && current[endCur - 1] === nextText[endNext - 1]) {
      endCur -= 1;
      endNext -= 1;
    }

    this.doc.transact(() => {
      if (endCur > start) this.yText.delete(start, endCur - start);
      if (endNext > start) this.yText.insert(start, nextText.slice(start, endNext));
    }, 'local');
  }

  updateCursor(cursor) {
    this.localCursor = cursor;
    this.broadcastPresence();
  }

  broadcastPresence() {
    this._broadcast({
      type: 'presence',
      peer: {
        id: this.clientId,
        name: this.displayName,
        color: this.color,
        ...this.localCursor,
        updatedAt: Date.now(),
      },
    });
  }

  sendChat(text) {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.yChat.push([
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        author: this.displayName,
        color: this.color,
        peerId: this.clientId,
        text: trimmed,
        ts: Date.now(),
      },
    ]);
  }

  setDisplayName(name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    this.displayName = trimmed;
    this.broadcastPresence();
  }

  destroy() {
    this.destroyed = true;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this._broadcast({ type: 'presence-leave', peerId: this.clientId });
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.doc.destroy();
  }
}
