/**
 * 零依赖 WebSocket 客户端（纯 Node.js 内置模块实现 RFC 6455）
 *
 * 仅支持: wss:// 连接 + 文本帧。专门用于讯飞星火 API。
 */

import tls from "tls";
import crypto from "crypto";
import { EventEmitter } from "events";

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export class TlsWebSocket extends EventEmitter {
  private socket: tls.TLSSocket | null = null;
  private frameBuffer = Buffer.alloc(0);
  private closed = false;

  connect(url: string): void {
    const parsed = new URL(url);
    const host = parsed.hostname;
    const port = parseInt(parsed.port) || 443;
    const path = parsed.pathname + parsed.search;
    const key = crypto.randomBytes(16).toString("base64");

    const socket = tls.connect(port, host, { servername: host }, () => {
      const req = [
        `GET ${path} HTTP/1.1`,
        `Host: ${host}`,
        `Upgrade: websocket`,
        `Connection: Upgrade`,
        `Sec-WebSocket-Key: ${key}`,
        `Sec-WebSocket-Version: 13`,
        "",
        "",
      ].join("\r\n");
      socket.write(req);
    });

    socket.setTimeout(30000);
    socket.on("timeout", () => {
      this.emit("error", new Error("连接超时"));
      socket.destroy();
    });

    let handshakeBuf = "";  // text until \r\n\r\n
    let handshakeDone = false;

    socket.on("data", (chunk: Buffer) => {
      if (!handshakeDone) {
        handshakeBuf += chunk.toString("utf-8");
        const idx = handshakeBuf.indexOf("\r\n\r\n");
        if (idx === -1) return;  // headers incomplete

        const header = handshakeBuf.slice(0, idx);
        const afterHeader = handshakeBuf.slice(idx + 4);

        if (!header.includes("101")) {
          this.emit("error", new Error(`WebSocket 握手失败: ${header.slice(0, 200)}`));
          socket.destroy();
          return;
        }

        // Verify accept
        const m = header.match(/Sec-WebSocket-Accept:\s*(.+)\r?\n/i);
        if (m) {
          const expected = crypto.createHash("sha1").update(key + WS_GUID).digest("base64");
          if (m[1].trim() !== expected) {
            this.emit("error", new Error("WebSocket 握手验证失败"));
            socket.destroy();
            return;
          }
        }

        handshakeDone = true;
        this.socket = socket;
        this.emit("open");

        // After-header data → binary Buffer (not text!)
        if (afterHeader.length > 0) {
          this.frameBuffer = Buffer.concat([this.frameBuffer, Buffer.from(afterHeader, "binary")]);
          this.tryParseFrames();
        }
      } else {
        // Raw binary frame data
        this.frameBuffer = Buffer.concat([this.frameBuffer, chunk]);
        this.tryParseFrames();
      }
    });

    socket.on("error", (err) => this.emit("error", err));
    socket.on("close", () => { this.closed = true; this.emit("close", 1000); });
  }

  send(text: string): void {
    if (!this.socket || this.closed) return;
    const payload = Buffer.from(text, "utf-8");
    this.socket.write(this.makeFrame(payload, 0x1));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.socket) {
      this.socket.write(this.makeFrame(Buffer.alloc(0), 0x8));
      this.socket.end();
    }
  }

  // ── frame creator (client → server, masked) ──

  private makeFrame(payload: Buffer, opcode: number): Buffer {
    const mask = crypto.randomBytes(4);
    const len = payload.length;
    const parts: Buffer[] = [Buffer.from([0x80 | opcode])];

    if (len < 126) {
      parts.push(Buffer.from([0x80 | len]));
    } else if (len < 65536) {
      const b = Buffer.allocUnsafe(3);
      b[0] = 0x80 | 126; b.writeUInt16BE(len, 1);
      parts.push(b);
    } else {
      const b = Buffer.allocUnsafe(9);
      b[0] = 0x80 | 127; b.writeBigUInt64BE(BigInt(len), 1);
      parts.push(b);
    }
    parts.push(mask);

    const masked = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) masked[i] = payload[i] ^ mask[i % 4];
    parts.push(masked);

    return Buffer.concat(parts);
  }

  // ── frame parser (server → client, unmasked) ──

  private tryParseFrames(): void {
    while (this.frameBuffer.length >= 2) {
      const b0 = this.frameBuffer[0];
      const b1 = this.frameBuffer[1];
      const opcode = b0 & 0x0f;

      let maskLen = b1 & 0x7f;
      let offset = 2;

      if (maskLen === 126) {
        if (this.frameBuffer.length < 4) return;
        maskLen = this.frameBuffer.readUInt16BE(2);
        offset = 4;
      } else if (maskLen === 127) {
        if (this.frameBuffer.length < 10) return;
        maskLen = Number(this.frameBuffer.readBigUInt64BE(2));
        offset = 10;
      }

      if (this.frameBuffer.length < offset + maskLen) return;

      const payload = this.frameBuffer.slice(offset, offset + maskLen);
      const consumed = offset + maskLen;
      this.frameBuffer = this.frameBuffer.slice(consumed);

      if (opcode === 0x8) {
        // Close
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
        this.emit("close", code);
        return;
      }
      if (opcode === 0x9) {
        // Ping → Pong
        const pong = Buffer.allocUnsafe(2 + payload.length);
        pong[0] = 0x80 | 0xA;
        pong[1] = payload.length;
        payload.copy(pong, 2);
        this.socket?.write(pong);
        continue;
      }
      if (opcode === 0x1 || opcode === 0x0) {
        this.emit("message", payload);
      }
    }
  }
}
