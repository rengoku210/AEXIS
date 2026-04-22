import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// We can define a list of hardcoded admin emails here or use an env var
const ADMIN_EMAILS = [
  "admin@aexis.com",
  "founder@aexis.com",
  "rammo@aexis.com" // Example email
];

export const ensureAdminRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId, claims } = context;
    const email = claims.email;

    if (!email) return { success: false };

    // Check if email is in the admin list or matches an admin env var
    const envAdminEmails = process.env.ADMIN_EMAILS ? process.env.ADMIN_EMAILS.split(",").map(e => e.trim()) : [];
    const allAdmins = [...ADMIN_EMAILS, ...envAdminEmails];

    if (allAdmins.includes(email)) {
      // Ensure they have the admin role in user_roles
      const { data: existingRole } = await supabaseAdmin
        .from("user_roles")
        .select("id")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();

      if (!existingRole) {
        await supabaseAdmin.from("user_roles").insert({
          user_id: userId,
          role: "admin",
        });
      }
      return { success: true, isAdmin: true };
    }

    return { success: true, isAdmin: false };
  });

export const grantSellerRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    
    // Update profile
    await supabaseAdmin
      .from("profiles")
      .update({ 
        seller_status: "pending", 
        seller_agreement_accepted_at: new Date().toISOString() 
      })
      .eq("id", userId);

    // Insert role
    const { data: existingRole } = await supabaseAdmin
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("role", "seller")
      .maybeSingle();

    if (!existingRole) {
      await supabaseAdmin.from("user_roles").insert({
        user_id: userId,
        role: "seller",
      });
    }

    return { success: true };
  });
