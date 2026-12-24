import { Show, UserButton } from "@clerk/react";
import { Shield } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { GoogleSignInButton } from "./GoogleSignInButton";

export function AuthControl() {
  const { t } = useTranslation();
  const { user } = useCurrentUser();

  return (
    <div className="flex shrink-0 items-center gap-2">
      <Show when="signed-out">
        <GoogleSignInButton size="sm" />
      </Show>

      <Show when="signed-in">
        {user?.role === "admin" && (
          <span className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-gold-soft px-2.5 py-1 text-[11px] font-bold text-gold xl:inline-flex">
            <Shield className="h-3 w-3" />
            {t("auth.adminBadge")}
          </span>
        )}
        <UserButton
          appearance={{
            elements: {
              avatarBox: "h-8 w-8 ring-2 ring-brand/20",
            },
          }}
        />
      </Show>
    </div>
  );
}
