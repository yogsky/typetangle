// The chat service changed its events: room ids are strings, mentions are no longer sent, and a guest who leaves has no user id.
// The handlers were written for the old events.

interface ChatMessage {
  roomId: string;
  author: string;
  text: string;
}

interface ChatHandlers {
  onMessage: (message: ChatMessage) => void;
  onLeave: (userId: string | null) => void;
}

function connectChat(url: string, handlers: ChatHandlers) {
  const socket = new WebSocket(url);
  socket.addEventListener("message", ({ data }) => {
    const event = JSON.parse(data);
    if (event.type === "message") handlers.onMessage(event.message);
    if (event.type === "leave") handlers.onLeave(event.userId);
  });
  return socket;
}

const unreadMentions = new Map<number, number>();
const onlineUsers = new Set<string>();

function countMentions({ roomId, mentions }: { roomId: number; mentions: string[] }) {
  unreadMentions.set(roomId, (unreadMentions.get(roomId) ?? 0) + mentions.length);
}

function removeUser(userId: string) {
  onlineUsers.delete(userId);
}

export const openChat = () => connectChat("wss://chat.example.com", { onMessage: countMentions, onLeave: removeUser });
