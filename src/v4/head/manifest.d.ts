declare module "virtual:h1-assets" {
  type Asset = import("../foundation/contracts").Asset;
  const variants: Record<string, { high: Asset; low: Asset; builtin: Asset }>;
  export default variants;
}
