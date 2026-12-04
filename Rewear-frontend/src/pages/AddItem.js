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
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="mb-10 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-editorial">Seller Studio</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            List an Archival Piece
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Upload up to 5 natural-light photographs. All submissions are reviewed prior to listing.
          </p>
        </div>

        <Link to="/dashboard" className="btn-secondary px-5 py-2.5 text-[11px]">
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
