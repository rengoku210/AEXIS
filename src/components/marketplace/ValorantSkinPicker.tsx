import { useState, useEffect } from "react";
import { Search, X, Check } from "lucide-react";

interface ValorantSkin {
  uuid: string;
  displayName: string;
  displayIcon: string;
}

interface SkinPickerProps {
  selectedSkins: string[]; // array of UUIDs
  onChange: (skins: string[], calculatedValue: number) => void;
}

export function ValorantSkinPicker({ selectedSkins, onChange }: SkinPickerProps) {
  const [allSkins, setAllSkins] = useState<ValorantSkin[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open && allSkins.length > 0) return;
    if (open && allSkins.length === 0) {
      setLoading(true);
      fetch("https://valorant-api.com/v1/weapons/skins")
        .then((r) => r.json())
        .then((data) => {
          // Filter out standard/base skins
          const filtered = data.data.filter((s: any) => s.displayName !== "Standard" && !s.displayName.includes("Standard") && s.displayIcon !== null);
          setAllSkins(filtered);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [open, allSkins.length]);

  const toggleSkin = (skin: ValorantSkin) => {
    let next: string[];
    if (selectedSkins.includes(skin.uuid)) {
      next = selectedSkins.filter((id) => id !== skin.uuid);
    } else {
      next = [...selectedSkins, skin.uuid];
    }
    // Very rough value calculation: ~1500 INR per premium skin
    const value = next.length * 1500;
    onChange(next, value);
  };

  const filtered = allSkins.filter((s) => s.displayName.toLowerCase().includes(search.toLowerCase())).slice(0, 20);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {selectedSkins.map((id) => {
          const skin = allSkins.find((s) => s.uuid === id);
          return (
            <div key={id} className="flex items-center gap-2 bg-surface-elevated border border-border rounded px-2 py-1 text-xs">
              {skin?.displayIcon && <img src={skin.displayIcon} alt="" className="w-6 h-4 object-contain" />}
              <span>{skin?.displayName || "Loading..."}</span>
              <button type="button" onClick={() => onChange(selectedSkins.filter(s => s !== id), (selectedSkins.length - 1) * 1500)} className="text-muted-foreground hover:text-foreground">
                <X className="size-3" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="relative">
        <div className="flex items-center gap-2">
           <button type="button" onClick={() => setOpen(!open)} className="px-4 py-2 border border-border rounded-lg bg-surface-elevated text-sm font-semibold transition-colors hover:border-crimson/50">
             {open ? "Close Skin Picker" : "Open Skin Picker"}
           </button>
        </div>

        {open && (
          <div className="absolute top-full left-0 mt-2 w-full max-w-md bg-surface border border-border rounded-lg p-4 shadow-xl z-10 max-h-96 overflow-y-auto">
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search skins..."
                className="w-full bg-surface-elevated border border-border rounded pl-9 pr-3 py-2 text-sm outline-none focus:border-crimson/50"
              />
            </div>

            {loading ? (
              <p className="text-xs text-muted-foreground text-center py-4">Loading skins from Valorant API...</p>
            ) : (
              <div className="space-y-1">
                {filtered.map((skin) => {
                  const isSelected = selectedSkins.includes(skin.uuid);
                  return (
                    <button
                      key={skin.uuid}
                      type="button"
                      onClick={() => toggleSkin(skin)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded text-left transition-colors ${isSelected ? "bg-crimson/20 border border-crimson/50" : "hover:bg-surface-elevated border border-transparent"}`}
                    >
                      <div className="w-12 h-8 flex items-center justify-center shrink-0 bg-void rounded">
                        <img src={skin.displayIcon} alt="" className="max-w-full max-h-full object-contain" />
                      </div>
                      <span className="text-sm flex-1">{skin.displayName}</span>
                      {isSelected && <Check className="size-4 text-crimson" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
