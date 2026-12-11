"use server";

import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { requireArea } from "@/modules/identity/session";
import { addLocation, adjustStock, archiveSupplier, issueStock, recordPurchase, saveItem, saveSupplier, transferStock } from "@/modules/inventory";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, text } from "../form-helpers";

// Suppliers, items and stock movements. Each action re-checks the session;
// the services check the permission.

const done = (message: string): FormState => {
  revalidatePath("/admin/inventory");
  revalidatePath("/admin");
  return { ok: message };
};

export async function saveSupplierAction(supplierId: string | null, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await saveSupplier(session.ctx, supplierId, {
      name: text(formData, "name"),
      contactName: optional(formData, "contactName"),
      phone: optional(formData, "phone"),
      email: optional(formData, "email"),
      address: optional(formData, "address"),
      taxId: optional(formData, "taxId"),
      notes: optional(formData, "notes"),
    });
  } catch (error) {
    return failure(error);
  }
  return done(supplierId ? await say("toast.supplierSaved") : await say("toast.supplierAdded"));
}

export async function archiveSupplierAction(supplierId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await archiveSupplier(session.ctx, supplierId);
  } catch (error) {
    return failure(error);
  }
  return done(await say("toast.supplierArchived"));
}

export async function saveItemAction(itemId: string | null, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await saveItem(session.ctx, itemId, {
      sku: text(formData, "sku"),
      name: text(formData, "name"),
      unit: optional(formData, "unit"),
      category: optional(formData, "category"),
      minQuantity: optional(formData, "minQuantity"),
      supplierId: optional(formData, "supplierId"),
    });
  } catch (error) {
    return failure(error);
  }
  return done(itemId ? await say("toast.itemSaved") : await say("toast.itemAdded"));
}

export async function addLocationAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await addLocation(session.ctx, { name: text(formData, "name") });
  } catch (error) {
    return failure(error);
  }
  return done(await say("toast.placeAdded"));
}

export async function recordPurchaseAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const purchaseDate = optionalDate(formData, "purchaseDate");
  if (!purchaseDate) return { error: await say("toast.err.purchaseDate") };
  try {
    await recordPurchase(session.ctx, {
      supplierId: text(formData, "supplierId"),
      purchaseDate,
      note: optional(formData, "note"),
      lines: [{ itemId: text(formData, "itemId"), locationId: text(formData, "locationId"), quantity: text(formData, "quantity"), unitCost: text(formData, "unitCost") }],
    });
  } catch (error) {
    return failure(error);
  }
  return done(await say("toast.purchase"));
}

export async function issueStockAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await issueStock(session.ctx, {
      itemId: text(formData, "itemId"),
      locationId: text(formData, "locationId"),
      quantity: text(formData, "quantity"),
      projectId: optional(formData, "projectId"),
      interventionReference: optional(formData, "interventionReference"),
      note: optional(formData, "note"),
    });
  } catch (error) {
    return failure(error);
  }
  return done(await say("toast.issued"));
}

export async function adjustStockAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await adjustStock(session.ctx, { itemId: text(formData, "itemId"), locationId: text(formData, "locationId"), counted: text(formData, "counted"), note: text(formData, "note") });
  } catch (error) {
    return failure(error);
  }
  return done(await say("toast.counted"));
}

export async function transferStockAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await transferStock(session.ctx, {
      itemId: text(formData, "itemId"),
      fromLocationId: text(formData, "fromLocationId"),
      toLocationId: text(formData, "toLocationId"),
      quantity: text(formData, "quantity"),
    });
  } catch (error) {
    return failure(error);
  }
  return done(await say("toast.moved"));
}
