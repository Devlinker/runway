export type ProductCategory = "footwear" | "bottom" | "top";

export interface CatalogProduct {
  id: string;
  vendor: string;
  name: string;
  price: number;
  sizes: string[];
  thumbnail: string;
  url: string;
  category: ProductCategory;
}

export interface LookStop {
  stop: string;
  photoId: string;
  label: string;
  figure: string;
  shoeId: string;
  bottomId: string;
  topId: string;
  shoeX: number;
}

export interface CatalogData {
  currency: "USD";
  bundleDiscountRate: number;
  products: Record<string, CatalogProduct>;
  looks: LookStop[];
}

export interface PinSpec {
  index: 1 | 2 | 3;
  product: CatalogProduct;
  xPercent: number;
  yPercent: number;
}

export interface BagRow {
  key: string;
  productId: string;
  size: string;
  unitPrice: number;
  quantity: number;
  isBundleItem: boolean;
}

