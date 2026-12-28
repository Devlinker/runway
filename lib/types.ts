export interface CatalogProduct {
  id: string;
  mongoId?: string;
  vendor: string;
  name: string;
  price: number;
  salePrice?: number | null;
  sizes: string[];
  colors?: string[];
  thumbnail: string;
  images?: string[];
  url: string;
  category: string;
  categoryName?: string;
  categorySlug?: string;
  stock?: number;
  sku?: string;
  description?: string;
  shortDescription?: string;
}

export interface LookPinData {
  id?: string;
  index: number;
  productId: string;
  xPercent: number;
  yPercent: number;
  label?: string;
  imageUrl?: string;
}

export interface LookBundleData {
  id: string;
  title: string;
  productIds: string[];
  originalTotal: number;
  discountPercentage: number;
  bundlePrice: number;
}

export interface LookStop {
  id?: string;
  stop: string;
  photoId: string;
  label: string;
  description?: string;
  figure: string;
  shoeId?: string;
  bottomId?: string;
  topId?: string;
  shoeX?: number;
  products?: Array<CatalogProduct & { position?: number }>;
  pins?: LookPinData[];
  bundle?: LookBundleData | null;
}

export interface CatalogData {
  currency: string;
  storeName?: string;
  bundleDiscountRate: number;
  products: Record<string, CatalogProduct>;
  looks: LookStop[];
}

export interface PinSpec {
  index: number;
  product: CatalogProduct;
  xPercent: number;
  yPercent: number;
  label?: string;
}

export interface BagRow {
  key: string;
  productId: string;
  size: string;
  unitPrice: number;
  originalUnitPrice?: number;
  quantity: number;
  isBundleItem: boolean;
  bundleDiscountPercentage?: number;
}
