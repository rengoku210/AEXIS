import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { z } from "zod";
import { Upload, X, Star, ShieldAlert, Video } from "lucide-react";
import { ValorantSkinPicker } from "@/components/marketplace/ValorantSkinPicker";

export const Route = createFileRoute("/seller/edit/$id")({
  component: EditListing,
});

const schema = z.object({
  title: z.string().trim().min(8, "Title must be at least 8 characters").max(120),
  description: z.string().trim().min(40, "Description must be at least 40 characters").max(4000),
  price_inr: z.number().int().min(1, "Price must be > 0").max(10_000_000),
  delivery_time_hours: z.number().int().min(1).max(720),
  category_id: z.string().uuid("Choose a category"),
  cover_image_url: z.string().url("Add at least one image"),
});

interface CategoryRow { id: string; name: string }

function EditListing() {
  const { id } = Route.useParams();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [rentPrice, setRentPrice] = useState("");
  const [delivery, setDelivery] = useState("24");
  const [categoryId, setCategoryId] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [coverUrl, setCoverUrl] = useState<string>("");
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [selectedSkins, setSelectedSkins] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionStatus, setActionStatus] = useState<"pending" | "draft">("pending");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void supabase.from("categories").select("id,name").eq("is_active", true).order("sort_order").then(({ data }) => {
      if (data) setCategories(data);
    });

    void supabase.from("listings").select("*").eq("id", id).maybeSingle().then(({ data }) => {
      if (data) {
        setTitle(data.title);
        setDescription(data.description);
        setPrice(data.price_inr.toString());
        setDelivery(data.delivery_time_hours.toString());
        setCategoryId(data.category_id);
        setImages(data.images as string[]);
        setCoverUrl(data.cover_image_url || "");
        
        const attrs = data.attributes as any;
        if (attrs) {
          setRentPrice(attrs.rent_price_inr?.toString() || "");
          setSelectedSkins(attrs.valorant_skins || []);
          setVideoUrl(attrs.preview_video_url || "");
        }
      }
      setLoading(false);
    });
  }, [id]);

  if (profile && profile.seller_status !== "approved") {
    return (
      <div className="max-w-xl">
        <div className="glass-strong rounded-2xl p-8 text-center">
          <ShieldAlert className="size-10 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2">Verification required</h2>
          <p className="text-sm text-muted-foreground mb-6">
            Complete identity verification before editing listings.
          </p>
          <Link to="/seller/kyc" className="inline-block bg-crimson px-6 py-3 rounded-lg font-semibold text-sm uppercase tracking-wider">
            View KYC status
          </Link>
        </div>
      </div>
    );
  }

  if (loading) return <div className="p-8">Loading...</div>;

  const handleFiles = async (files: FileList | null) => {
    if (!files || !user) return;
    if (images.length + files.length > 6) {
      toast.error("Maximum 6 images per listing");
      return;
    }
    setUploading(true);
    const uploaded: string[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) {
        toast.error(`${file.name} is not an image`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 5MB`);
        continue;
      }
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("listing-images")
        .upload(path, file, { cacheControl: "3600", upsert: false });
      if (upErr) { toast.error(upErr.message); continue; }
      const { data: urlData } = supabase.storage.from("listing-images").getPublicUrl(path);
      uploaded.push(urlData.publicUrl);
    }
    if (uploaded.length) {
      const next = [...images, ...uploaded];
      setImages(next);
      if (!coverUrl) setCoverUrl(uploaded[0]);
    }
    setUploading(false);
  };

  const handleVideoFile = async (files: FileList | null) => {
    if (!files || !files[0] || !user) return;
    const file = files[0];
    if (!file.type.startsWith("video/")) {
      toast.error(`${file.name} is not a video`);
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Video exceeds 20MB limit");
      return;
    }
    setUploadingVideo(true);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "mp4";
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("listing-videos")
      .upload(path, file, { cacheControl: "3600", upsert: false });
    if (upErr) { 
      toast.error(upErr.message);
      setUploadingVideo(false);
      return; 
    }
    const { data: urlData } = supabase.storage.from("listing-videos").getPublicUrl(path);
    setVideoUrl(urlData.publicUrl);
    setUploadingVideo(false);
  };

  const removeImage = (url: string) => {
    const next = images.filter((u) => u !== url);
    setImages(next);
    if (coverUrl === url) setCoverUrl(next[0] ?? "");
  };

  const submit = async (e: React.FormEvent, submitStatus: "draft" | "pending") => {
    e.preventDefault();
    if (!user) return;
    const parsed = schema.safeParse({
      title,
      description,
      price_inr: Number(price),
      delivery_time_hours: Number(delivery),
      category_id: categoryId,
      cover_image_url: coverUrl,
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Invalid input"); return; }
    setSubmitting(true);
    setActionStatus(submitStatus);
    const { error } = await supabase.from("listings").update({
      category_id: parsed.data.category_id,
      title: parsed.data.title,
      description: parsed.data.description,
      price_inr: parsed.data.price_inr,
      delivery_time_hours: parsed.data.delivery_time_hours,
      cover_image_url: parsed.data.cover_image_url,
      images: images as never,
      status: submitStatus,
      attributes: {
        valorant_skins: selectedSkins,
        preview_video_url: videoUrl || null,
        rent_price_inr: Number(rentPrice) || null,
        allow_rent: Boolean(rentPrice)
      }
    }).eq("id", id);
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    toast.success(submitStatus === "draft" ? "Listing saved as draft" : "Listing submitted for review");
    navigate({ to: "/seller" });
  };

  return (
    <div className="max-w-3xl">
      <h2 className="text-xl font-bold mb-1">Edit listing</h2>
      <p className="text-sm text-muted-foreground mb-6">Submitted listings are reviewed by Aexis moderators before going live.</p>

      <form onSubmit={(e) => submit(e, actionStatus)} className="glass-strong rounded-2xl p-8 space-y-5">
        <Field label="Listing title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} className="input-style" />
        </Field>

        <div className="grid md:grid-cols-2 gap-5">
          <Field label="Category">
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required className="input-style">
              <option value="">— Select —</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Delivery time (hours)">
            <input type="number" min={1} max={720} value={delivery} onChange={(e) => setDelivery(e.target.value)} required className="input-style" />
          </Field>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          <Field label="Price (INR)">
            <input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} required className="input-style" />
            <p className="font-mono text-[10px] text-muted-foreground mt-1">You receive the full amount. Payouts via Razorpay.</p>
          </Field>
          <Field label="Rent Price per week (INR) - Optional">
            <input type="number" min={0} value={rentPrice} onChange={(e) => setRentPrice(e.target.value)} placeholder="Leave blank to disable renting" className="input-style" />
            <p className="font-mono text-[10px] text-muted-foreground mt-1">Allow users to rent this asset.</p>
          </Field>
        </div>

        <Field label="Account Contents (Valorant Skins)">
           <ValorantSkinPicker 
             selectedSkins={selectedSkins} 
             onChange={(skins, calcValue) => {
               setSelectedSkins(skins);
               if (!price || confirm(`Auto-calculated inventory value is ~${calcValue} INR. Update price?`)) {
                 if (calcValue > 0) setPrice(calcValue.toString());
               }
             }} 
           />
        </Field>

        <Field label="Listing images (up to 6)">
          <div className="grid grid-cols-3 gap-3">
            {images.map((url) => (
              <div key={url} className="relative group aspect-square rounded-lg overflow-hidden border border-border bg-surface-elevated">
                <img src={url} alt="" className="w-full h-full object-cover" />
                <button type="button" onClick={() => removeImage(url)} className="absolute top-1 right-1 size-6 rounded-full bg-black/70 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <X className="size-3.5 text-white" />
                </button>
                {coverUrl === url ? (
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-crimson text-white text-[9px] font-mono uppercase tracking-widest flex items-center gap-1"><Star className="size-2.5 fill-current" /> Cover</span>
                ) : (
                  <button type="button" onClick={() => setCoverUrl(url)} className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-mono uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">Set cover</button>
                )}
              </div>
            ))}
            {images.length < 6 && (
              <label className="aspect-square rounded-lg border border-dashed border-border bg-surface-elevated hover:border-crimson/40 cursor-pointer flex flex-col items-center justify-center gap-2 text-muted-foreground transition-colors">
                <Upload className="size-5" />
                <span className="font-mono text-[10px] uppercase tracking-widest">{uploading ? "Uploading…" : "Add image"}</span>
                <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void handleFiles(e.target.files); e.target.value = ""; }} />
              </label>
            )}
          </div>
          <p className="font-mono text-[10px] text-muted-foreground mt-2">PNG, JPG or WebP · max 5MB each. The first image becomes the cover by default.</p>
        </Field>
        <Field label="Preview Video (Optional)">
          {videoUrl ? (
            <div className="relative group aspect-video rounded-lg overflow-hidden border border-border bg-surface-elevated">
              <video src={videoUrl} controls className="w-full h-full object-contain" />
              <button type="button" onClick={() => setVideoUrl("")} className="absolute top-2 right-2 size-8 rounded-full bg-black/70 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <X className="size-4 text-white" />
              </button>
            </div>
          ) : (
            <label className="h-24 rounded-lg border border-dashed border-border bg-surface-elevated hover:border-crimson/40 cursor-pointer flex flex-col items-center justify-center gap-2 text-muted-foreground transition-colors">
              <Video className="size-5" />
              <span className="font-mono text-[10px] uppercase tracking-widest">{uploadingVideo ? "Uploading…" : "Add MP4/WebM Video"}</span>
              <input type="file" accept="video/mp4,video/webm" className="hidden" onChange={(e) => { void handleVideoFile(e.target.files); e.target.value = ""; }} />
            </label>
          )}
          <p className="font-mono text-[10px] text-muted-foreground mt-2">Max 20MB. Helps build buyer trust.</p>
        </Field>

        <Field label="Detailed description">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={8} maxLength={4000} className="input-style font-light leading-relaxed resize-y" />
        </Field>

        <div className="flex gap-4 pt-4">
          <button type="button" onClick={(e) => submit(e, "draft")} disabled={submitting} className="flex-1 bg-surface-elevated border border-border text-foreground py-3.5 rounded-lg font-semibold text-sm uppercase tracking-wider hover:border-crimson/50 disabled:opacity-50 transition-colors">
            {submitting && actionStatus === "draft" ? "Saving..." : "Save as Draft"}
          </button>
          <button type="button" onClick={(e) => submit(e, "pending")} disabled={submitting} className="flex-1 bg-crimson text-foreground py-3.5 rounded-lg font-semibold text-sm uppercase tracking-wider hover:bg-crimson-glow disabled:opacity-50 transition-colors">
            {submitting && actionStatus === "pending" ? "Submitting..." : "Submit for review"}
          </button>
        </div>
      </form>

      <style>{`.input-style { width:100%; background:var(--surface-elevated); border:1px solid var(--border); border-radius:0.5rem; padding:0.75rem 1rem; font-size:0.875rem; color:var(--foreground); outline:none; transition:border-color .15s; }
      .input-style:focus { border-color: oklch(0.55 0.22 25 / 0.5); }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2 block">{label}</label>
      {children}
    </div>
  );
}
