import { useEffect, useRef, useState } from 'react';
import {
  Users,
  X,
  Link2,
  Check,
  Send,
  LogOut,
  Wifi,
  WifiOff,
  MessageSquare,
} from 'lucide-react';

export default function CollabDrawer({
  open,
  onClose,
  roomId,
  status = 'disconnected',
  displayName,
  onDisplayNameChange,
  peers = [],
  chatMessages = [],
  onStartRoom,
  onJoinRoom,
  onLeaveRoom,
  onSendChat,
}) {
  const [joinCode, setJoinCode] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [copied, setCopied] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length, open]);

  if (!open) return null;

  const shareUrl = roomId
    ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomId)}`
    : '';

  const copyShareUrl = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleJoin = (e) => {
    e.preventDefault();
    const raw = joinCode.trim();
    if (!raw) return;
    const match = raw.match(/[?&]room=([^&]+)/i);
    const code = match ? decodeURIComponent(match[1]) : raw;
    onJoinRoom(code);
    setJoinCode('');
  };

  const handleChatSubmit = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput);
    setChatInput('');
  };

  const isLive = status === 'hosting' || status === 'connected';
  const statusBadge =
    status === 'hosting'
      ? { label: 'Hosting room', cls: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/15' }
      : status === 'connected'
      ? { label: 'Connected', cls: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/15' }
      : status === 'connecting' || status === 'reconnecting'
      ? { label: 'Connecting…', cls: 'text-amber-600 dark:text-amber-400 bg-amber-500/15' }
      : status === 'offline'
      ? { label: 'Offline (local)', cls: 'text-rose-600 dark:text-rose-400 bg-rose-500/15' }
      : { label: 'Not in room', cls: 'text-slate-500 bg-slate-200 dark:bg-slate-800' };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Live Collaboration & Chat"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm h-full bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live Room & Chat
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close collaboration drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Room Controls */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 text-xs shrink-0">
          <div className="flex items-center justify-between">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${statusBadge.cls}`}>
              {isLive ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {statusBadge.label}
            </span>
            {roomId && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center gap-1 text-[10.5px] text-rose-500 hover:underline"
              >
                <LogOut className="w-3 h-3" />
                Leave
              </button>
            )}
          </div>

          <label className="block">
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              Your display name
            </span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => onDisplayNameChange(e.target.value)}
              placeholder="e.g. Pawan"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>

          {!roomId ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={onStartRoom}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors"
              >
                Create Shareable Room (Yjs + WebRTC)
              </button>
              <form onSubmit={handleJoin} className="flex gap-1.5">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Paste room code or URL"
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs"
                >
                  Join
                </button>
              </form>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Uses peer-to-peer WebRTC (`PeerJS`) + `Yjs` CRDT so edits merge conflict-free with no backend database.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2.5 py-1.5 font-mono text-[10.5px] text-slate-700 dark:text-slate-300"
                />
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>

              {/* Active Peers */}
              <div className="space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Peers ({peers.length + 1})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    {displayName} (you)
                  </span>
                  {peers.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10.5px] text-slate-700 dark:text-slate-200"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: p.color || '#0ea5e9' }}
                      />
                      {p.name}
                      {p.line && (
                        <span className="font-mono text-[9.5px] text-slate-400">
                          L{p.line}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Room Chat */}
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <MessageSquare className="w-3.5 h-3.5" />
            Room Chat
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
            {chatMessages.length === 0 ? (
              <p className="text-center text-[11px] text-slate-400 py-8">
                {roomId
                  ? 'No messages yet. Say hi to your collaborator!'
                  : 'Create or join a room to start chatting in real time.'}
              </p>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                    <span
                      className="font-semibold"
                      style={{ color: msg.color || '#10b981' }}
                    >
                      {msg.author}
                    </span>
                    <span className="text-slate-400 font-mono">
                      {new Date(msg.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-800 dark:text-slate-200 break-words leading-snug">
                    {msg.text}
                  </p>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleChatSubmit}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex gap-1.5 shrink-0"
          >
            <input
              type="text"
              value={chatInput}
              disabled={!roomId}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={roomId ? 'Message collaborators…' : 'Join a room to chat'}
              className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!roomId || !chatInput.trim()}
              aria-label="Send chat message"
              className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
