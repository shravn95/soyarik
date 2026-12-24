import type { WebSocket } from "ws";

/**
 * Lightweight in-memory WebSocket connection hub (single-instance MVP).
 * Swap to Redis pub/sub when scaling horizontally beyond one API instance.
 */
class ChatHub {
  private socketsByUser = new Map<string, Set<WebSocket>>();

  register(userId: string, socket: WebSocket) {
    let set = this.socketsByUser.get(userId);
    if (!set) {
      set = new Set();
      this.socketsByUser.set(userId, set);
    }
    set.add(socket);
  }

  unregister(userId: string, socket: WebSocket) {
    const set = this.socketsByUser.get(userId);
    if (!set) return;
    set.delete(socket);
    if (set.size === 0) {
      this.socketsByUser.delete(userId);
    }
  }

  emitToUsers(userIds: string[], payload: unknown) {
    const encoded = JSON.stringify(payload);
    for (const userId of userIds) {
      const set = this.socketsByUser.get(userId);
      if (!set) continue;
      for (const socket of Array.from(set)) {
        if (socket.readyState !== 1 /* OPEN */) {
          this.unregister(userId, socket);
          continue;
        }
        try {
          socket.send(encoded);
        } catch {
          this.unregister(userId, socket);
        }
      }
    }
  }
}

export const chatHub = new ChatHub();
