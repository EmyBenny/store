"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImageIcon, Pencil, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPublicLogoUrl } from "@/config/business";
import {
  deleteCategoryAction,
  saveCategoryAction,
  uploadCategoryImageAction,
} from "@/modules/catalog/actions";
import type { ActionResult } from "@/types/auth";
import type { CategoryRecord } from "@/types/catalog";

interface CategoriesClientProps {
  tenantId: string;
  canWrite: boolean;
  categories: CategoryRecord[];
}

export function CategoriesClient({ tenantId, canWrite, categories }: CategoriesClientProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [state, formAction, pending] = useActionState(saveCategoryAction, null);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();

  function runAction(fn: () => Promise<ActionResult>) {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback(res);
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {canWrite ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-1 h-fit">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {editing ? `Edit: ${editing.name}` : "New category"}
          </h2>

          {state?.message ? (
            <div className="mt-3">
              <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
            </div>
          ) : null}

          <form key={editing?.id ?? "new"} action={formAction} className="mt-4 space-y-4">
            <input type="hidden" name="tenantId" value={tenantId} />
            <input type="hidden" name="categoryId" value={editing?.id ?? ""} />

            <div>
              <Label htmlFor="cat-name">Category name</Label>
              <Input
                id="cat-name"
                name="name"
                required
                defaultValue={editing?.name ?? ""}
                className="mt-1.5"
                placeholder="e.g. Smartphones"
              />
            </div>

            <div>
              <Label htmlFor="cat-slug">Slug (optional)</Label>
              <Input
                id="cat-slug"
                name="slug"
                defaultValue={editing?.slug ?? ""}
                className="mt-1.5 font-mono text-xs"
                placeholder="auto-generated"
              />
            </div>

            <div>
              <Label htmlFor="cat-parent">Parent category</Label>
              <select
                id="cat-parent"
                name="parentId"
                defaultValue={editing?.parent_id ?? ""}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="">None (top-level)</option>
                {categories
                  .filter((c) => c.id !== editing?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <Label htmlFor="cat-desc">Description</Label>
              <textarea
                id="cat-desc"
                name="description"
                rows={2}
                defaultValue={editing?.description ?? ""}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cat-sort">Sort order</Label>
                <Input
                  id="cat-sort"
                  name="sortOrder"
                  type="number"
                  min={0}
                  defaultValue={editing?.sort_order ?? 0}
                  className="mt-1.5 tabular-nums"
                />
              </div>
              <div>
                <Label htmlFor="cat-vis">Visibility</Label>
                <select
                  id="cat-vis"
                  name="isVisible"
                  defaultValue={editing?.is_visible === false ? "off" : "on"}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="on">Visible</option>
                  <option value="off">Hidden</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" disabled={pending}>
                {pending ? "Saving..." : editing ? "Save changes" : "Create category"}
              </Button>
              {editing ? (
                <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </form>
        </section>
      ) : null}

      <section className={`space-y-4 ${canWrite ? "lg:col-span-2" : "lg:col-span-3"}`}>
        {feedback?.message ? (
          <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {categories.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No categories yet. Create your first category to organise products on your storefront.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Parent</th>
                    <th className="px-4 py-3">Products</th>
                    <th className="px-4 py-3">Visibility</th>
                    {canWrite ? <th className="px-4 py-3 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {categories.map((cat) => {
                    const imgUrl = getPublicLogoUrl(cat.image_path);
                    const parentName =
                      categories.find((c) => c.id === cat.parent_id)?.name ?? "—";
                    return (
                      <tr key={cat.id}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {imgUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={imgUrl}
                                alt={cat.name}
                                className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                              />
                            ) : (
                              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                                <ImageIcon className="h-4 w-4" />
                              </span>
                            )}
                            <div>
                              <p className="font-medium text-slate-900">{cat.name}</p>
                              <p className="font-mono text-xs text-slate-500">/{cat.slug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{parentName}</td>
                        <td className="px-4 py-3 text-xs tabular-nums text-slate-700">
                          {cat.product_count}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={cat.is_visible ? "text-emerald-700" : "text-slate-400"}>
                            {cat.is_visible ? "Visible" : "Hidden"}
                          </span>
                        </td>
                        {canWrite ? (
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <label className="cursor-pointer rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50">
                                Image
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,image/avif"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    const fd = new FormData();
                                    fd.set("tenantId", tenantId);
                                    fd.set("categoryId", cat.id);
                                    fd.set("image", file);
                                    runAction(() => uploadCategoryImageAction(fd));
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => setEditing(cat)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                                aria-label={`Edit ${cat.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("tenantId", tenantId);
                                  fd.set("categoryId", cat.id);
                                  runAction(() => deleteCategoryAction(fd));
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-200 text-red-700 hover:bg-red-50"
                                aria-label={`Delete ${cat.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
