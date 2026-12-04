import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ItemForm from "../components/ItemForm";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

function EditItem() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);

  const currentUserId = user?._id || user?.id;
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    let isMounted = true;
    api
      .get(`/items/${id}`)
      .then((res) => {
        if (!isMounted) return;
        const loadedItem = res.data;
        const uploaderId = loadedItem?.uploader?._id || loadedItem?.uploader;
        if (
          currentUserId &&
          uploaderId &&
          uploaderId.toString() !== currentUserId.toString() &&
          !isAdmin
        ) {
          toast.error("You can only edit your own listings.");
          navigate("/dashboard");
          return;
        }
        setItem(loadedItem);
      })
      .catch((err) => {
        if (!isMounted) return;
        toast.error(getErrorMessage(err, "Unable to load listing for editing."));
        navigate("/dashboard");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [currentUserId, id, isAdmin, navigate, toast]);

  const handleUpdate = async ({ formData, keptImages, newFiles }) => {
    const payload = new FormData();
    Object.entries(formData).forEach(([key, val]) => {
      if (val !== null && val !== undefined) {
        payload.append(key, val.toString().trim());
      }
    });
    payload.append("existingImages", JSON.stringify(keptImages));
    newFiles.forEach((file) => payload.append("images", file));

    try {
      const res = await api.put(`/items/${id}`, payload, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data?.item && res.data.item.isApproved === false) {
        toast.success("Listing updated and queued for moderation review.");
      } else {
        toast.success("Listing updated!");
      }
      navigate("/dashboard");
    } catch (err) {
      const msg = getErrorMessage(err, "Failed to update listing.");
      toast.error(msg);
      throw new Error(msg);
    }
  };

  if (loading || !item) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-10">
        <div className="h-96 animate-pulse border border-line bg-white" />
      </div>
    );
  }

  const initialImages =
    Array.isArray(item.images) && item.images.length > 0
      ? item.images
      : item.imageUrl
      ? [item.imageUrl]
      : [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="mb-10 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-editorial">Seller Studio</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            Edit Listing
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Refine photography, measurements, or pricing for &ldquo;{item.title}&rdquo;.
          </p>
        </div>

        <Link to="/dashboard" className="btn-secondary px-5 py-2.5 text-[11px]">
          ← Back to Wardrobe
        </Link>
      </div>

      <ItemForm
        initialValues={item}
        initialImages={initialImages}
        submitLabel="Save Changes"
        submittingLabel="Saving Changes..."
        onSubmit={handleUpdate}
      />
    </div>
  );
}

export default EditItem;
