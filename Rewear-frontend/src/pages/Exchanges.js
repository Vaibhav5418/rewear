import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";

const SWAP_BADGE = {
  pending: "bg-canvas-muted text-charcoal-soft",
  accepted: "bg-forest-tint text-forest",
  declined: "bg-terracotta-tint text-terracotta",
  cancelled: "bg-canvas-muted text-charcoal-muted",
};

function Exchanges() {
  const toast = useToast();
  const [tab, setTab] = useState("incoming");
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadSwaps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/swaps/my");
      setIncoming(res.data?.incoming || []);
      setOutgoing(res.data?.outgoing || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load clothing exchanges."));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSwaps();
  }, [loadSwaps]);

  const handleAction = async (swapId, action) => {
    setBusyId(swapId);
    try {
      const res = await api.patch(`/swaps/${swapId}`, { action });
      toast.success(res.data?.message || "Exchange updated.");
      await loadSwaps();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update exchange proposal."));
    } finally {
      setBusyId(null);
    }
  };

  const list = tab === "incoming" ? incoming : outgoing;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-stone-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Circular Swaps
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Clothing Exchanges
          </h1>
          <p className="mt-1 text-sm text-charcoal-muted">
            Trade pieces directly with other members—zero cash required.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("incoming")}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-colors ${
              tab === "incoming"
                ? "bg-forest text-white"
                : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
            }`}
          >
            Incoming ({incoming.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("outgoing")}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-colors ${
              tab === "outgoing"
                ? "bg-forest text-white"
                : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
            }`}
          >
            Sent ({outgoing.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, idx) => (
            <div key={idx} className="h-36 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
          <h2 className="font-display text-xl font-bold text-charcoal">
            No {tab} swap proposals yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            Open any listing in the catalog and click &ldquo;Propose Clothing Swap&rdquo; to offer one of your live pieces.
          </p>
          <Link to="/shop" className="btn-primary mt-6">
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {list.map((swap) => {
            const reqImg =
              (Array.isArray(swap.requestedItem?.images) && swap.requestedItem.images[0]) ||
              swap.requestedItem?.imageUrl;
            const offImg =
              (Array.isArray(swap.offeredItem?.images) && swap.offeredItem.images[0]) ||
              swap.offeredItem?.imageUrl;

            return (
              <div
                key={swap._id}
                className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-border pb-4">
                  <div className="text-xs text-charcoal-muted">
                    {tab === "incoming" ? (
                      <>
                        From <strong className="text-charcoal">{swap.requester?.name}</strong>
                      </>
                    ) : (
                      <>
                        To <strong className="text-charcoal">{swap.owner?.name}</strong>
                      </>
                    )}{" "}
                    · {new Date(swap.createdAt).toLocaleDateString()}
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      SWAP_BADGE[swap.status] || "bg-canvas-muted"
                    }`}
                  >
                    {swap.status}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 items-center gap-4 md:grid-cols-11">
                  {/* Offered piece */}
                  <Link
                    to={`/item/${swap.offeredItem?._id}`}
                    className="flex items-center gap-3 rounded-2xl border border-stone-border bg-canvas p-3 md:col-span-5"
                  >
                    <img
                      src={getImageUrl(offImg)}
                      alt={swap.offeredItem?.title || "Offered"}
                      className="h-16 w-14 shrink-0 rounded-xl object-cover"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-forest">
                        Offered Piece
                      </p>
                      <p className="truncate font-display text-sm font-bold text-charcoal">
                        {swap.offeredItem?.title || "Unavailable"}
                      </p>
                      <p className="text-xs text-charcoal-muted">
                        Rs. {Number(swap.offeredItem?.points || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </Link>

                  <div className="text-center font-display text-lg font-bold text-forest md:col-span-1">
                    ⇄
                  </div>

                  {/* Requested piece */}
                  <Link
                    to={`/item/${swap.requestedItem?._id}`}
                    className="flex items-center gap-3 rounded-2xl border border-stone-border bg-canvas p-3 md:col-span-5"
                  >
                    <img
                      src={getImageUrl(reqImg)}
                      alt={swap.requestedItem?.title || "Requested"}
                      className="h-16 w-14 shrink-0 rounded-xl object-cover"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-muted">
                        Requested Piece
                      </p>
                      <p className="truncate font-display text-sm font-bold text-charcoal">
                        {swap.requestedItem?.title || "Unavailable"}
                      </p>
                      <p className="text-xs text-charcoal-muted">
                        Rs. {Number(swap.requestedItem?.points || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </Link>
                </div>

                {swap.message && (
                  <p className="mt-4 rounded-xl bg-canvas-subtle px-4 py-2.5 text-xs text-charcoal-soft">
                    &ldquo;{swap.message}&rdquo;
                  </p>
                )}

                {swap.status === "pending" && (
                  <div className="mt-4 flex justify-end gap-2.5 border-t border-stone-border pt-4">
                    {tab === "incoming" ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === swap._id}
                          onClick={() => handleAction(swap._id, "decline")}
                          className="rounded-full border border-terracotta/40 bg-terracotta-tint px-4 py-2 text-xs font-semibold text-terracotta hover:bg-terracotta hover:text-white"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={busyId === swap._id}
                          onClick={() => handleAction(swap._id, "accept")}
                          className="btn-primary px-5 py-2 text-xs"
                        >
                          Accept Exchange
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === swap._id}
                        onClick={() => handleAction(swap._id, "cancel")}
                        className="btn-secondary px-4 py-2 text-xs"
                      >
                        Cancel Proposal
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Exchanges;
