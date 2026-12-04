import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { useToast } from "../context/ToastContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";

function Messages() {
  const { user } = useAuth();
  const { notifications } = useNotifications();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialThread = searchParams.get("thread") || "";
  const composeRecipientId = searchParams.get("to") || "";
  const composeRecipientName = searchParams.get("name") || "Seller";
  const composeItemId = searchParams.get("item") || "";
  const composeItemTitle = searchParams.get("itemTitle") || "";

  const [threads, setThreads] = useState([]);
  const [activeThreadKey, setActiveThreadKey] = useState(initialThread);
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState("");
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [sending, setSending] = useState(false);

  const lastMessageNotifRef = useRef(null);
  const skipNextFetchRef = useRef(false);

  const currentUserId = user?._id || user?.id;

  const loadThreads = useCallback(async () => {
    try {
      const res = await api.get("/messages/threads");
      const list = res.data?.threads || [];
      setThreads(list);
      if (!activeThreadKey && !composeRecipientId && list.length > 0) {
        setActiveThreadKey(list[0].threadKey);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load messages."));
    } finally {
      setLoadingThreads(false);
    }
  }, [activeThreadKey, composeRecipientId, toast]);

  const loadThreadMessages = useCallback(
    async (threadKey) => {
      if (!threadKey) {
        setMessages([]);
        return;
      }
      try {
        const res = await api.get(
          `/messages/thread/${encodeURIComponent(threadKey)}`
        );
        setMessages(res.data?.messages || []);
      } catch (err) {
        toast.error(getErrorMessage(err, "Unable to load conversation."));
      }
    },
    [toast]
  );

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (!activeThreadKey) {
      setMessages([]);
      return;
    }
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    loadThreadMessages(activeThreadKey);
  }, [activeThreadKey, loadThreadMessages]);

  useEffect(() => {
    const latest = notifications[0];
    if (!latest || latest.type !== "message") return;
    const key = latest._id || `${latest.createdAt || ""}:${latest.title || ""}`;
    if (lastMessageNotifRef.current === key) return;
    lastMessageNotifRef.current = key;

    loadThreads();
    if (activeThreadKey) {
      loadThreadMessages(activeThreadKey);
    }
  }, [notifications, activeThreadKey, loadThreads, loadThreadMessages]);

  const activeThreadMeta = threads.find((t) => t.threadKey === activeThreadKey);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draftText.trim();
    if (!text) return;

    const targetRecipientId = activeThreadMeta?.peer?._id || composeRecipientId;
    const targetItemId = activeThreadMeta?.item?._id || composeItemId || undefined;

    if (!targetRecipientId) {
      toast.error("Select a conversation or message a seller from a product page.");
      return;
    }

    setSending(true);
    try {
      const res = await api.post("/messages", {
        recipientId: targetRecipientId,
        itemId: targetItemId,
        text,
      });

      setDraftText("");
      const newKey = res.data?.threadKey;
      if (newKey && newKey !== activeThreadKey) {
        skipNextFetchRef.current = true;
        setActiveThreadKey(newKey);
        setSearchParams({ thread: newKey });
      }
      setMessages((prev) => [...prev, res.data.message]);
      loadThreads();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to send message."));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-end justify-between border-b border-stone-border pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Inbox
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Buyer &amp; Seller Messages
          </h1>
        </div>
        <Link to="/shop" className="btn-secondary px-4 py-2 text-xs">
          Browse Catalog
        </Link>
      </div>

      <div className="grid min-h-[540px] grid-cols-1 overflow-hidden rounded-3xl border border-stone-border bg-white shadow-editorial lg:grid-cols-12">
        {/* Threads Sidebar */}
        <aside className="border-b border-stone-border bg-canvas-subtle/40 lg:col-span-4 lg:border-b-0 lg:border-r">
          <div className="border-b border-stone-border px-5 py-3.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Conversations ({threads.length})
            </h2>
          </div>

          {loadingThreads ? (
            <div className="space-y-3 p-4">
              {[...Array(3)].map((_, idx) => (
                <div key={idx} className="h-16 animate-pulse rounded-2xl bg-canvas-muted" />
              ))}
            </div>
          ) : threads.length === 0 && !composeRecipientId ? (
            <div className="p-6 text-center text-sm text-charcoal-muted">
              No messages yet. Open any piece and click &ldquo;Message Seller&rdquo; to start a chat.
            </div>
          ) : (
            <div className="divide-y divide-stone-border">
              {threads.map((thread) => {
                const isSelected = thread.threadKey === activeThreadKey;
                const thumb =
                  (Array.isArray(thread.item?.images) && thread.item.images[0]) ||
                  thread.item?.imageUrl;

                return (
                  <button
                    key={thread.threadKey}
                    type="button"
                    onClick={() => {
                      setActiveThreadKey(thread.threadKey);
                      setSearchParams({ thread: thread.threadKey });
                    }}
                    className={`flex w-full items-center gap-3 px-5 py-4 text-left transition-colors ${
                      isSelected ? "bg-forest-tint/70" : "hover:bg-white"
                    }`}
                  >
                    <img
                      src={getImageUrl(thumb)}
                      alt={thread.item?.title || "Conversation"}
                      className="h-12 w-10 shrink-0 rounded-lg border border-stone-border object-cover"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-display text-sm font-bold text-charcoal">
                          {thread.peer?.name || "Member"}
                        </p>
                        {thread.unreadCount > 0 && (
                          <span className="rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-white">
                            {thread.unreadCount}
                          </span>
                        )}
                      </div>
                      {thread.item?.title && (
                        <p className="truncate text-[11px] font-semibold text-forest">
                          {thread.item.title}
                        </p>
                      )}
                      <p className="truncate text-xs text-charcoal-muted">
                        {thread.lastMessage}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active Conversation */}
        <section className="flex flex-col lg:col-span-8">
          <div className="border-b border-stone-border px-6 py-4">
            {activeThreadMeta ? (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-base font-bold text-charcoal">
                    {activeThreadMeta.peer?.name || "Member"}
                  </h3>
                  {activeThreadMeta.item && (
                    <Link
                      to={`/item/${activeThreadMeta.item._id}`}
                      className="text-xs font-semibold text-forest hover:underline"
                    >
                      Re: {activeThreadMeta.item.title} →
                    </Link>
                  )}
                </div>
              </div>
            ) : composeRecipientId ? (
              <div>
                <h3 className="font-display text-base font-bold text-charcoal">
                  New message to {composeRecipientName}
                </h3>
                {composeItemTitle && (
                  <p className="text-xs font-semibold text-forest">
                    Re: {composeItemTitle}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-charcoal-muted">Select a conversation</p>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-canvas/50 p-6">
            {messages.length === 0 ? (
              <p className="py-12 text-center text-sm text-charcoal-muted">
                {activeThreadKey || composeRecipientId
                  ? "Send a message below to ask about fit, fabric, or shipping."
                  : "Your conversations will appear here."}
              </p>
            ) : (
              messages.map((msg) => {
                const isMine =
                  (msg.sender?._id || msg.sender) === currentUserId;
                return (
                  <div
                    key={msg._id}
                    className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-md rounded-2xl px-4 py-2.5 text-sm ${
                        isMine
                          ? "bg-forest text-white"
                          : "border border-stone-border bg-white text-charcoal"
                      }`}
                    >
                      <p className="leading-relaxed">{msg.text}</p>
                      <p
                        className={`mt-1 text-[10px] ${
                          isMine ? "text-forest-sage" : "text-charcoal-muted"
                        }`}
                      >
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {(activeThreadMeta || composeRecipientId) && (
            <form
              onSubmit={handleSend}
              className="flex gap-3 border-t border-stone-border bg-white p-4"
            >
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Write a message about measurements, condition, or pickup..."
                className="input-editorial flex-1 py-2.5"
              />
              <button
                type="submit"
                disabled={sending || !draftText.trim()}
                className="btn-primary px-6 py-2.5 text-xs"
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

export default Messages;
