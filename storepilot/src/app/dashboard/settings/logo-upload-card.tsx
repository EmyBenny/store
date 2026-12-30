"use client";

import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Upload } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { removeBusinessLogoAction, uploadBusinessLogoAction } from "@/modules/tenants/actions";

interface LogoUploadCardProps {
  tenantId: string;
  businessName: string;
  logoUrl: string | null;
  canEdit: boolean;
}

export function LogoUploadCard({
  tenantId,
  businessName,
  logoUrl,
  canEdit,
}: LogoUploadCardProps) {
  const router = useRouter();
  const [uploadState, uploadAction, isUploading] = useActionState(uploadBusinessLogoAction, null);
  const [isRemoving, startRemoving] = useTransition();

  function handleRemove() {
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    startRemoving(async () => {
      await removeBusinessLogoAction(fd);
      router.refresh();
    });
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="font-display text-base font-semibold text-slate-900">Business logo</h2>
      <p className="mt-1 text-xs text-slate-500">
        Upload a PNG, JPEG, WebP, or AVIF image up to 5 MB. SVG uploads are blocked for security.
      </p>

      {uploadState?.message ? (
        <div className="mt-4">
          <Alert tone={uploadState.ok ? "success" : "error"}>{uploadState.message}</Alert>
        </div>
      ) : null}

      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={`${businessName} logo`}
            className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
          />
        ) : (
          <div className="inline-flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-2xl font-semibold text-slate-400">
            {businessName.trim().charAt(0).toUpperCase()}
          </div>
        )}

        {canEdit ? (
          <div className="flex flex-1 flex-col gap-3">
            <form action={uploadAction} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="tenantId" value={tenantId} />
              <input
                type="file"
                name="logo"
                accept="image/png,image/jpeg,image/webp,image/avif"
                required
                className="block max-w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-50"
              />
              <Button type="submit" size="sm" disabled={isUploading}>
                <Upload className="h-3.5 w-3.5" />
                {isUploading ? "Uploading..." : "Upload logo"}
              </Button>
            </form>

            {logoUrl ? (
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isRemoving}
                  onClick={handleRemove}
                  className="text-red-700 hover:bg-red-50 hover:text-red-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isRemoving ? "Removing..." : "Remove current logo"}
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Only business owners and admins can change the business logo.
          </p>
        )}
      </div>
    </section>
  );
}
