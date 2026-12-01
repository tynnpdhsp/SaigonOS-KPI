// SPDX-License-Identifier: Apache-2.0
import type { Product } from "../../model/types";
import { get } from "../../services/api";

export async function approvedProducts(year: number): Promise<Product[]> {
  const catalogs = await get<{ id: number }[]>(`catalogs?select=id&status=eq.approved&year=eq.${year}`);
  if (!catalogs.length) {
    return [];
  }
  return get<Product[]>(
    `catalog_products?select=id,catalog_id,level,task,output,coefficient,needs_file&catalog_id=eq.${catalogs[0]!.id}&order=level,task`,
  );
}

export function productLabel(product: Product): string {
  return `${product.task} (${product.output}, hệ số ${product.coefficient.toLocaleString("vi-VN")})`;
}
