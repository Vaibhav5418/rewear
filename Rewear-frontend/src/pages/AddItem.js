import React from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ItemForm from "../components/ItemForm";
import { useToast } from "../context/ToastContext";

function AddItem() {
  const navigate = useNavigate();
  const toast = useToast();

  const handleCreate = async ({ formData, newFiles }) => {
    const payload = new FormData();
    Object.entries(formData).forEach(([key, val]) => {
      if (val !== null && val !== undefined) {
        payload.append(key, val.toString().trim());
      }
    });
    newFiles.forEach((file) => payload.append("images", file));

    try {
      await api.post("/items", payload, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Piece submitted! It is now pending curator approval.");
      navigate("/dashboard");
    } catch (err) {
      const msg = getErrorMessage(err, "Failed to list item.");
      toast.error(msg);
      throw new Error(msg);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Seller Studio
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            List a Pre-Loved Piece
          </h1>
          <p className="mt-1.5 text-sm text-charcoal-muted">
            Upload up to 5 photos. Submissions are reviewed by a moderator before going live.
          </p>
        </div>

        <Link to="/dashboard" className="btn-secondary px-4 py-2 text-xs">
          ← My Wardrobe
        </Link>
      </div>

      <ItemForm
        submitLabel="Submit Listing for Review"
        submittingLabel="Uploading & Submitting..."
        onSubmit={handleCreate}
      />
    </div>
  );
}

export default AddItem;
