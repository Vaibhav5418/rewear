import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";

const SWAP_BADGE = {
  pending: "border-line bg-canvas-muted text-charcoal-soft",
  accepted: "border-forest/25 bg-forest-tint text-forest",
  declined: "border-terracotta/30 bg-terracotta-tint text-terracotta",
  cancelled: "border-line bg-canvas-muted text-charcoal-muted",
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
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="mb-10 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-editorial">Direct Barter</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            Garment Exchanges
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Propose and accept 1-to-1 archival garment trades with verified community members.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("incoming")}
            className={`border px-5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
              tab === "incoming"
                ? "border-forest bg-forest text-canvas"
                : "border-line bg-white text-charcoal-soft hover:border-charcoal"
            }`}
          >
            Incoming ({incoming.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("outgoing")}
            className={`border px-5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
              tab === "outgoing"
                ? "border-forest bg-forest text-canvas"
                : "border-line bg-white text-charcoal-soft hover:border-charcoal"
            }`}
          >
            Sent ({outgoing.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, idx) => (
            <div key={idx} className="h-36 animate-pulse border border-line bg-white" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="border border-line bg-white p-14 text-center">
          <h2 className="font-serif text-2xl text-charcoal">
            No {tab} exchange proposals yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            Open any piece in the collection and select &ldquo;Propose Exchange&rdquo; to offer a piece from your wardrobe.
          </p>
          <Link to="/shop" className="btn-primary mt-7">
            Discover the Collection
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {list.map((swap) => {
            const reqImg =
              (Array.isArray(swap.requestedItem?.images) && swap.requestedItem.images[0]) ||
              swap.requestedItem?.imageUrl;
            const offImg =
              (Array.isArray(swap.offeredItem?.images) && swap.offeredItem.images[0]) ||
              swap.offeredItem?.imageUrl;

            return (
              <div key={swap._id} className="border border-line bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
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
                    className={`border px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] ${
                      SWAP_BADGE[swap.status] || "border-line bg-canvas-muted"
                    }`}
                  >
                    {swap.status}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 items-center gap-4 md:grid-cols-11">
                  <Link
                    to={`/item/${swap.offeredItem?._id}`}
                    className="flex items-center gap-4 border border-line bg-canvas p-4 md:col-span-5"
                  >
                    <img
                      src={getImageUrl(offImg, swap.offeredItem)}
                      alt={swap.offeredItem?.title || "Offered"}
                      className="h-16 w-12 shrink-0 border border-line object-cover"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getRelatedFallbackImage(swap.offeredItem);
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-forest">
                        Offered Piece
                      </p>
                      <p className="truncate font-serif text-lg text-charcoal">
                        {swap.offeredItem?.title || "Unavailable"}
                      </p>
                      <p className="text-xs text-charcoal-muted">
                        Rs. {Number(swap.offeredItem?.points || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </Link>

                  <div className="text-center font-serif text-2xl text-olive md:col-span-1">
                    ⇄
                  </div>

                  <Link
                    to={`/item/${swap.requestedItem?._id}`}
                    className="flex items-center gap-4 border border-line bg-canvas p-4 md:col-span-5"
                  >
                    <img
                      src={getImageUrl(reqImg, swap.requestedItem)}
                      alt={swap.requestedItem?.title || "Requested"}
                      className="h-16 w-12 shrink-0 border border-line object-cover"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getRelatedFallbackImage(swap.requestedItem);
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-olive">
                        Requested Piece
                      </p>
                      <p className="truncate font-serif text-lg text-charcoal">
                        {swap.requestedItem?.title || "Unavailable"}
                      </p>
                      <p className="text-xs text-charcoal-muted">
                        Rs. {Number(swap.requestedItem?.points || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </Link>
                </div>

                {swap.message && (
                  <p className="mt-4 border-l-2 border-line-strong bg-canvas-subtle px-4 py-2.5 text-xs italic text-charcoal-soft">
                    &ldquo;{swap.message}&rdquo;
                  </p>
                )}

                {swap.status === "pending" && (
                  <div className="mt-5 flex justify-end gap-3 border-t border-line pt-4">
                    {tab === "incoming" ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === swap._id}
                          onClick={() => handleAction(swap._id, "decline")}
                          className="border border-terracotta/40 bg-terracotta-tint px-5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-terracotta hover:bg-terracotta hover:text-white"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={busyId === swap._id}
                          onClick={() => handleAction(swap._id, "accept")}
                          className="btn-primary px-6 py-2 text-[11px]"
                        >
                          Accept Exchange
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === swap._id}
                        onClick={() => handleAction(swap._id, "cancel")}
                        className="btn-secondary px-5 py-2 text-[11px]"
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
