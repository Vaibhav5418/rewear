import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { useToast } from "../context/ToastContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";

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
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="mb-8 flex items-end justify-between border-b border-line pb-5">
        <div>
          <p className="eyebrow-editorial">Direct Correspondence</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            Client &amp; Seller Messages
          </h1>
        </div>
        <Link to="/shop" className="btn-secondary px-5 py-2.5 text-[11px]">
          Browse Archive
        </Link>
      </div>

      <div className="grid min-h-[540px] grid-cols-1 overflow-hidden border border-line bg-white lg:grid-cols-12">
        {/* Threads Sidebar */}
        <aside className="border-b border-line bg-canvas-subtle/40 lg:col-span-4 lg:border-b-0 lg:border-r">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
              Conversations ({threads.length})
            </h2>
          </div>

          {loadingThreads ? (
            <div className="space-y-3 p-4">
              {[...Array(3)].map((_, idx) => (
                <div key={idx} className="h-16 animate-pulse bg-canvas-muted" />
              ))}
            </div>
          ) : threads.length === 0 && !composeRecipientId ? (
            <div className="p-8 text-center text-sm text-charcoal-muted">
              No messages yet. Select any piece and choose &ldquo;Message Seller&rdquo; to inquire.
            </div>
          ) : (
            <div className="divide-y divide-line">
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
                      src={getImageUrl(thumb, thread.item)}
                      alt={thread.item?.title || "Conversation"}
                      className="h-12 w-10 shrink-0 border border-line object-cover"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getRelatedFallbackImage(thread.item);
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-serif text-lg text-charcoal">
                          {thread.peer?.name || "Member"}
                        </p>
                        {thread.unreadCount > 0 && (
                          <span className="bg-forest px-2 py-0.5 text-[10px] font-medium text-canvas">
                            {thread.unreadCount}
                          </span>
                        )}
                      </div>
                      {thread.item?.title && (
                        <p className="truncate text-[10px] uppercase tracking-[0.14em] text-forest">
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
          <div className="border-b border-line px-6 py-4">
            {activeThreadMeta ? (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-serif text-xl text-charcoal">
                    {activeThreadMeta.peer?.name || "Member"}
                  </h3>
                  {activeThreadMeta.item && (
                    <Link
                      to={`/item/${activeThreadMeta.item._id}`}
                      className="text-[11px] font-medium uppercase tracking-[0.14em] text-forest hover:underline"
                    >
                      Re: {activeThreadMeta.item.title} →
                    </Link>
                  )}
                </div>
              </div>
            ) : composeRecipientId ? (
              <div>
                <h3 className="font-serif text-xl text-charcoal">
                  New inquiry to {composeRecipientName}
                </h3>
                {composeItemTitle && (
                  <p className="text-[11px] uppercase tracking-[0.14em] text-forest">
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
                  ? "Write below to ask regarding fit, textile composition, or dispatch."
                  : "Your direct correspondence appears here."}
              </p>
            ) : (
              messages.map((msg) => {
                const isMine = (msg.sender?._id || msg.sender) === currentUserId;
                return (
                  <div
                    key={msg._id}
                    className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-md px-4 py-3 text-sm ${
                        isMine
                          ? "border border-forest bg-forest text-canvas"
                          : "border border-line bg-white text-charcoal"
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
              className="flex gap-3 border-t border-line bg-white p-4"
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
