import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/admin/listings/$id")({
  component: AdminEditListing,
});

function AdminEditListing() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [listing, setListing] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void Promise.all([
      supabase.from("categories").select("id,name").order("sort_order"),
      supabase.from("listings").select("*").eq("id", id).maybeSingle()
    ]).then(([cats, lists]) => {
      if (cats.data) setCategories(cats.data);
      if (lists.data) setListing(lists.data);
      setLoading(false);
    });
  }, [id]);

  if (loading) return <div className="px-6 py-32 text-center">Loading...</div>;
  if (!listing) return <div className="px-6 py-32 text-center">Listing not found.</div>;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("listings").update({
      title: listing.title,
      price_inr: listing.price_inr,
      category_id: listing.category_id,
      status: listing.status,
      is_featured: listing.is_featured,
      description: listing.description,
      delivery_time_hours: listing.delivery_time_hours
    }).eq("id", id);
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Listing updated");
      navigate({ to: "/admin" });
    }
  };

  return (
    <div>
      <button onClick={() => navigate({ to: "/admin" })} className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 font-mono text-[10px] uppercase tracking-widest">
        <ArrowLeft className="size-3" /> Back to admin
      </button>
      <h2 className="text-xl font-bold mb-6">Edit Listing: {listing.title}</h2>
      
      <form onSubmit={save} className="glass rounded-2xl p-6 space-y-4">
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground mb-1 block">Title</label>
          <input value={listing.title} onChange={e => setListing({...listing, title: e.target.value})} className="w-full bg-surface border border-border rounded px-3 py-2 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground mb-1 block">Price (INR)</label>
            <input type="number" value={listing.price_inr} onChange={e => setListing({...listing, price_inr: Number(e.target.value)})} className="w-full bg-surface border border-border rounded px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground mb-1 block">Category</label>
            <select value={listing.category_id} onChange={e => setListing({...listing, category_id: e.target.value})} className="w-full bg-surface border border-border rounded px-3 py-2 text-sm">
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground mb-1 block">Status</label>
            <select value={listing.status} onChange={e => setListing({...listing, status: e.target.value})} className="w-full bg-surface border border-border rounded px-3 py-2 text-sm">
              <option value="draft">Draft</option>
              <option value="pending">Pending</option>
              <option value="active">Active</option>
              <option value="rejected">Rejected</option>
              <option value="sold">Sold</option>
              <option value="expired">Expired</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground mb-1 block">Featured</label>
            <select value={listing.is_featured ? "true" : "false"} onChange={e => setListing({...listing, is_featured: e.target.value === "true"})} className="w-full bg-surface border border-border rounded px-3 py-2 text-sm">
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </div>
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground mb-1 block">Description</label>
          <textarea rows={6} value={listing.description} onChange={e => setListing({...listing, description: e.target.value})} className="w-full bg-surface border border-border rounded px-3 py-2 text-sm resize-none" />
        </div>

        <button type="submit" disabled={saving} className="w-full bg-crimson py-2 rounded text-white font-bold tracking-widest uppercase text-sm">
          {saving ? "Saving..." : "Save Listing"}
        </button>
      </form>
    </div>
  );
}
