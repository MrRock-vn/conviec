const { WebSocketServer } = require('ws');
const { verifyAccessToken } = require('./jwt');
const { isTokenRevoked } = require('./tokenBlacklist');

const clientsByUser = new Map();
let wssInstance = null;
let heartbeatTimer = null;

function attachWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  wssInstance = wss;

  wss.on('connection', async (ws, req) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const authHeader = req.headers.authorization || '';
      const token =
        url.searchParams.get('token') ||
        (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null);

      if (!token) {
        ws.close(4001, 'Missing JWT token');
        return;
      }

      const payload = verifyAccessToken(token);
      if (payload.jti && (await isTokenRevoked(payload.jti))) {
        ws.close(4001, 'Token revoked');
        return;
      }

      const userId = payload.sub;
      ws.userId = userId;
      ws.isAlive = true;

      if (!clientsByUser.has(userId)) {
        clientsByUser.set(userId, new Set());
      }
      clientsByUser.get(userId).add(ws);

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('close', () => {
        const set = clientsByUser.get(userId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) clientsByUser.delete(userId);
        }
      });

      ws.send(
        JSON.stringify({
          type: 'CONNECTED',
          message: 'Kết nối WebSocket thời gian thực thành công.',
          timestamp: new Date().toISOString(),
        })
      );
    } catch {
      ws.close(4001, 'Invalid JWT token');
    }
  });

  // 30s heartbeat to detect & clean up dead connections
  heartbeatTimer = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);
  if (heartbeatTimer.unref) heartbeatTimer.unref();

  wss.on('close', () => {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    clientsByUser.clear();
  });

  return wss;
}

function notifyUser(userId, event) {
  if (!userId) return 0;
  const set = clientsByUser.get(userId.toString());
  if (!set || set.size === 0) return 0;
  const payload = JSON.stringify({
    ...event,
    timestamp: event.timestamp || new Date().toISOString(),
  });
  let sent = 0;
  for (const ws of set) {
    if (ws.readyState === 1) {
      ws.send(payload);
      sent++;
    }
  }
  return sent;
}

function closeWebSocketServer() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  if (wssInstance) {
    wssInstance.close();
    wssInstance = null;
  }
  clientsByUser.clear();
}

module.exports = {
  attachWebSocketServer,
  notifyUser,
  closeWebSocketServer,
};
