type ProductVariant = { id: string };

export function readProductVariant<Variant extends ProductVariant>(
  query: Pick<URLSearchParams, "getAll"> | null,
  variants: readonly Variant[],
): { status: "none" } | { status: "invalid" } | { status: "found"; variant: Variant } {
  const values = query?.getAll("variant") ?? [];
  if (values.length === 0) return { status: "none" };
  if (values.length !== 1 || values[0] === "") return { status: "invalid" };
  const variant = variants.find(({ id }) => id === values[0]);
  return variant ? { status: "found", variant } : { status: "invalid" };
}

export function productImageAnchor(
  image: { variantIds: readonly string[] },
  variants: readonly ProductVariant[],
): string | undefined {
  if (image.variantIds.length !== 1) return;
  const [id] = image.variantIds;
  if (variants.some((variant) => variant.id === id)) return "variant-" + id;
}
