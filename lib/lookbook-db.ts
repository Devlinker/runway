import { ObjectId, type Filter } from "mongodb";
import { getEffectiveProductPrice, roundMoney } from "./catalog";
import { getMongoDb } from "./mongodb";
import type {
  CatalogData,
  CatalogProduct,
  LookBundleData,
  LookPinData,
  LookStop,
} from "./types";

interface StoreSettingsDoc {
  key?: string;
  currency?: string;
  storeName?: string;
}

interface CategoryDoc {
  _id: ObjectId;
  slug?: string;
  name?: string;
  status?: string;
}

interface ProductDoc {
  _id: ObjectId;
  slug?: string;
  brand?: string;
  name: string;
  price: number;
  discountPrice?: number | null;
  sizes?: string[];
  colors?: string[];
  images?: string[];
  productUrl?: string;
  category?: ObjectId | string;
  stock?: number;
  sku?: string;
  status?: string;
  description?: string;
  shortDescription?: string;
}

interface LookbookProductRef {
  product: ObjectId | string;
  position?: number;
}

interface LookbookDoc {
  _id: ObjectId;
  slug?: string;
  title: string;
  description?: string;
  stopNumber?: string;
  bannerImage?: string;
  galleryImages?: string[];
  displayOrder?: number;
  isActive?: boolean;
  isFeatured?: boolean;
  products?: LookbookProductRef[];
  createdAt?: Date;
}

interface LookbookPinDoc {
  _id: ObjectId;
  lookbook: ObjectId | string;
  product: ObjectId | string;
  imageUrl?: string;
  pinNumber?: number;
  xPercent: number;
  yPercent: number;
  label?: string;
  createdAt?: Date;
}

interface BundleOfferDoc {
  _id: ObjectId;
  title?: string;
  lookbook?: ObjectId | string;
  products?: Array<ObjectId | string>;
  originalTotal?: number;
  discountPercentage?: number;
  bundlePrice?: number;
  isActive?: boolean;
}

function refToString(ref: ObjectId | string | undefined | null): string {
  if (!ref) return "";
  return typeof ref === "string" ? ref : ref.toHexString();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mapProductDoc(
  doc: ProductDoc,
  categoriesById: Map<string, { name: string; slug: string }>
): CatalogProduct {
  const categoryKey = refToString(doc.category);
  const categoryMeta = categoriesById.get(categoryKey);
  const images = Array.isArray(doc.images)
    ? doc.images.filter((img): img is string => typeof img === "string" && img.length > 0)
    : [];
  const price = Number.isFinite(Number(doc.price)) ? Number(doc.price) : 0;
  const rawDiscount = doc.discountPrice;
  const salePrice =
    typeof rawDiscount === "number" &&
    Number.isFinite(rawDiscount) &&
    rawDiscount > 0 &&
    rawDiscount < price
      ? rawDiscount
      : null;

  return {
    id: doc.slug?.trim() || doc._id.toHexString(),
    mongoId: doc._id.toHexString(),
    vendor: doc.brand?.trim() || doc.shortDescription?.trim() || "",
    name: doc.name,
    price,
    salePrice,
    sizes: Array.isArray(doc.sizes)
      ? doc.sizes.filter((s): s is string => typeof s === "string" && s.length > 0)
      : [],
    colors: Array.isArray(doc.colors)
      ? doc.colors.filter((c): c is string => typeof c === "string" && c.length > 0)
      : [],
    thumbnail: images[0] ?? "",
    images,
    url: doc.productUrl?.trim() || "",
    category: categoryMeta?.slug || "uncategorized",
    categoryName: categoryMeta?.name,
    categorySlug: categoryMeta?.slug,
    stock: typeof doc.stock === "number" && Number.isFinite(doc.stock) ? doc.stock : undefined,
    sku: doc.sku,
    description: doc.description,
    shortDescription: doc.shortDescription,
  };
}

async function loadStoreMeta() {
  const db = await getMongoDb();
  const [settingsDoc, categoryDocs] = await Promise.all([
    db.collection<StoreSettingsDoc>("storeSettings").findOne({ key: "default" })
      .then((doc) => doc ?? db.collection<StoreSettingsDoc>("storeSettings").findOne({})),
    db.collection<CategoryDoc>("categories").find({}).toArray(),
  ]);

  const categoriesById = new Map<string, { name: string; slug: string }>();
  const categoriesBySlug = new Map<string, ObjectId>();
  for (const cat of categoryDocs) {
    const id = cat._id.toHexString();
    const slug = cat.slug?.trim() || id;
    const name = cat.name?.trim() || slug;
    categoriesById.set(id, { name, slug });
    categoriesBySlug.set(slug.toLowerCase(), cat._id);
  }

  return {
    db,
    currency: (settingsDoc?.currency || "USD").toUpperCase(),
    storeName: settingsDoc?.storeName || "Runway",
    categoriesById,
    categoriesBySlug,
  };
}

const LOCAL_UPLOAD_URL_RE =
  /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/api\/uploads\/[^?#]+(?:[?#].*)?)$/i;

export function getRemoteBackendUrl(): string {
  return (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
}

export function getCatalogSource(): "mongodb" | "remote" | "none" {
  if (process.env.MONGODB_URI?.trim()) return "mongodb";
  if (getRemoteBackendUrl()) return "remote";
  return "none";
}

function normalizeAssetUrl(
  assetPath: string | undefined | null,
  backendUrl: string
): string {
  if (!assetPath) return "";
  const trimmed = assetPath.trim();
  const localMatch = trimmed.match(LOCAL_UPLOAD_URL_RE);
  if (localMatch?.[1]) {
    return localMatch[1];
  }
  if (backendUrl && trimmed.startsWith(`${backendUrl}/api/uploads/`)) {
    return trimmed.slice(backendUrl.length);
  }
  return trimmed;
}

function normalizeProductAssets(
  product: CatalogProduct,
  backendUrl: string
): CatalogProduct {
  const images = Array.isArray(product.images)
    ? product.images.map((img) => normalizeAssetUrl(img, backendUrl)).filter(Boolean)
    : [];
  const thumbnail = normalizeAssetUrl(product.thumbnail, backendUrl) || images[0] || "";
  return {
    ...product,
    thumbnail,
    images,
  };
}

async function fetchRemoteCatalog(backendUrl: string): Promise<CatalogData> {
  const res = await fetch(`${backendUrl}/api/store/lookbook`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Remote lookbook API returned HTTP ${res.status}`);
  }
  const raw = (await res.json()) as Partial<CatalogData>;
  if (!raw || !Array.isArray(raw.looks) || !raw.products) {
    throw new Error("Invalid lookbook payload from remote backend");
  }

  const products: Record<string, CatalogProduct> = {};
  for (const [key, prod] of Object.entries(raw.products)) {
    if (!prod) continue;
    products[key] = normalizeProductAssets(prod, backendUrl);
  }

  const looks: LookStop[] = raw.looks.map((look) => ({
    ...look,
    figure: normalizeAssetUrl(look.figure, backendUrl),
    products: Array.isArray(look.products)
      ? look.products.map((p) => normalizeProductAssets(p, backendUrl))
      : undefined,
    pins: Array.isArray(look.pins)
      ? look.pins.map((pin) => ({
          ...pin,
          imageUrl: pin.imageUrl
            ? normalizeAssetUrl(pin.imageUrl, backendUrl)
            : pin.imageUrl,
        }))
      : undefined,
  }));

  return {
    currency: (raw.currency || "USD").toUpperCase(),
    storeName: raw.storeName || "Runway",
    bundleDiscountRate:
      typeof raw.bundleDiscountRate === "number" &&
      Number.isFinite(raw.bundleDiscountRate)
        ? raw.bundleDiscountRate
        : 0,
    products,
    looks,
  };
}

export async function getLiveCatalogFromDb(): Promise<CatalogData> {
  const source = getCatalogSource();
  if (source === "remote") {
    return fetchRemoteCatalog(getRemoteBackendUrl());
  }
  if (source === "none") {
    throw new Error(
      "Missing MONGODB_URI or NEXT_PUBLIC_API_URL environment variable"
    );
  }

  const { db, currency, storeName, categoriesById } = await loadStoreMeta();

  const [productDocs, lookbookDocs] = await Promise.all([
    db.collection<ProductDoc>("products").find({ status: "active" }).toArray(),
    db
      .collection<LookbookDoc>("lookbooks")
      .find({ isActive: true })
      .sort({ displayOrder: 1, createdAt: 1 })
      .toArray(),
  ]);

  const productsBySlug: Record<string, CatalogProduct> = {};
  const productsByMongoId = new Map<string, CatalogProduct>();

  for (const doc of productDocs) {
    const mapped = mapProductDoc(doc, categoriesById);
    productsBySlug[mapped.id] = mapped;
    productsByMongoId.set(doc._id.toHexString(), mapped);
  }

  const lookbookIds = lookbookDocs.map((l) => l._id);
  const [pinDocs, bundleDocs] =
    lookbookIds.length > 0
      ? await Promise.all([
          db
            .collection<LookbookPinDoc>("lookbookPins")
            .find({ lookbook: { $in: lookbookIds } })
            .sort({ pinNumber: 1, createdAt: 1 })
            .toArray(),
          db
            .collection<BundleOfferDoc>("bundleOffers")
            .find({ lookbook: { $in: lookbookIds }, isActive: true })
            .toArray(),
        ])
      : [[], []];

  const pinsByLookbookId = new Map<string, LookbookPinDoc[]>();
  for (const pin of pinDocs) {
    const key = refToString(pin.lookbook);
    if (!key) continue;
    const list = pinsByLookbookId.get(key) ?? [];
    list.push(pin);
    pinsByLookbookId.set(key, list);
  }

  const bundleByLookbookId = new Map<string, BundleOfferDoc>();
  for (const bundle of bundleDocs) {
    const key = refToString(bundle.lookbook);
    if (!key || bundleByLookbookId.has(key)) continue;
    bundleByLookbookId.set(key, bundle);
  }

  const looks: LookStop[] = lookbookDocs.map((doc, lookIdx) => {
    const lookMongoId = doc._id.toHexString();
    const refs = Array.isArray(doc.products)
      ? [...doc.products].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      : [];

    const resolvedProducts: Array<CatalogProduct & { position?: number }> = [];
    for (let i = 0; i < refs.length; i++) {
      const ref = refs[i];
      const prod = productsByMongoId.get(refToString(ref.product));
      if (!prod) continue;
      resolvedProducts.push({
        ...prod,
        position: typeof ref.position === "number" ? ref.position : i + 1,
      });
    }

    const rawPins = pinsByLookbookId.get(lookMongoId) ?? [];
    const pins: LookPinData[] = [];
    for (let i = 0; i < rawPins.length; i++) {
      const pin = rawPins[i];
      const prod = productsByMongoId.get(refToString(pin.product));
      if (!prod) continue;
      pins.push({
        id: pin._id.toHexString(),
        index: typeof pin.pinNumber === "number" ? pin.pinNumber : pins.length + 1,
        productId: prod.id,
        xPercent: Number(pin.xPercent),
        yPercent: Number(pin.yPercent),
        label: pin.label,
        imageUrl: pin.imageUrl,
      });
    }

    const rawBundle = bundleByLookbookId.get(lookMongoId);
    let bundle: LookBundleData | null = null;
    if (rawBundle) {
      const bundleProducts = (rawBundle.products ?? [])
        .map((ref) => productsByMongoId.get(refToString(ref)))
        .filter((p): p is CatalogProduct => Boolean(p));
      const basisProducts =
        bundleProducts.length > 0 ? bundleProducts : resolvedProducts;
      if (basisProducts.length > 0) {
        const liveOriginalTotal = roundMoney(
          basisProducts.reduce((sum, p) => sum + getEffectiveProductPrice(p), 0)
        );
        const discountPercentage =
          typeof rawBundle.discountPercentage === "number" &&
          Number.isFinite(rawBundle.discountPercentage)
            ? Math.max(0, Math.min(100, rawBundle.discountPercentage))
            : 0;
        const pricesMatchStored =
          typeof rawBundle.originalTotal === "number" &&
          Math.abs(rawBundle.originalTotal - liveOriginalTotal) < 0.01;
        const bundlePrice =
          pricesMatchStored &&
          typeof rawBundle.bundlePrice === "number" &&
          Number.isFinite(rawBundle.bundlePrice)
            ? roundMoney(rawBundle.bundlePrice)
            : roundMoney(liveOriginalTotal * (1 - discountPercentage / 100));

        bundle = {
          id: rawBundle._id.toHexString(),
          title: rawBundle.title?.trim() || "Complete the look",
          productIds: basisProducts.map((p) => p.id),
          originalTotal: liveOriginalTotal,
          discountPercentage,
          bundlePrice,
        };
      }
    }

    const shoeProd =
      resolvedProducts.find((p) => p.category === "footwear") ??
      resolvedProducts[0];
    const bottomProd =
      resolvedProducts.find((p) => p.category === "bottom") ??
      resolvedProducts[1];
    const topProd =
      resolvedProducts.find((p) => p.category === "top") ??
      resolvedProducts[2];
    const shoePin = shoeProd
      ? pins.find((pin) => pin.productId === shoeProd.id)
      : pins[0];

    return {
      id: lookMongoId,
      stop: doc.stopNumber?.trim() || String(lookIdx + 1).padStart(2, "0"),
      photoId: doc.slug?.trim() || lookMongoId,
      label: doc.title,
      description: doc.description,
      figure: doc.bannerImage?.trim() || doc.galleryImages?.[0] || "",
      shoeId: shoeProd?.id,
      bottomId: bottomProd?.id,
      topId: topProd?.id,
      shoeX: shoePin?.xPercent,
      products: resolvedProducts,
      pins,
      bundle,
    };
  });

  const firstActiveBundle = looks.find((l) => l.bundle !== null)?.bundle;
  const bundleDiscountRate = firstActiveBundle
    ? firstActiveBundle.discountPercentage / 100
    : 0;

  return {
    currency,
    storeName,
    bundleDiscountRate,
    products: productsBySlug,
    looks,
  };
}

export async function getProductsFromDb(options?: {
  category?: string;
  search?: string;
}): Promise<{
  currency: string;
  storeName: string;
  count: number;
  products: CatalogProduct[];
}> {
  const source = getCatalogSource();
  if (source === "remote") {
    const catalog = await fetchRemoteCatalog(getRemoteBackendUrl());
    let list = Object.values(catalog.products);
    if (options?.category?.trim()) {
      const catSlug = options.category.trim().toLowerCase();
      list = list.filter(
        (p) => (p.categorySlug || p.category || "").toLowerCase() === catSlug
      );
    }
    if (options?.search?.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter((p) =>
        [p.name, p.vendor, p.sku, p.id, p.shortDescription]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q))
      );
    }
    return {
      currency: catalog.currency,
      storeName: catalog.storeName || "Runway",
      count: list.length,
      products: list,
    };
  }
  if (source === "none") {
    throw new Error(
      "Missing MONGODB_URI or NEXT_PUBLIC_API_URL environment variable"
    );
  }

  const { db, currency, storeName, categoriesById, categoriesBySlug } =
    await loadStoreMeta();

  const filter: Filter<ProductDoc> = { status: "active" };

  if (options?.category?.trim()) {
    const catSlug = options.category.trim().toLowerCase();
    const catId = categoriesBySlug.get(catSlug);
    if (!catId) {
      return { currency, storeName, count: 0, products: [] };
    }
    filter.category = catId;
  }

  if (options?.search?.trim()) {
    const rx = new RegExp(escapeRegex(options.search.trim()), "i");
    filter.$or = [
      { name: rx },
      { brand: rx },
      { sku: rx },
      { slug: rx },
      { shortDescription: rx },
    ];
  }

  const docs = await db
    .collection<ProductDoc>("products")
    .find(filter)
    .sort({ createdAt: 1, name: 1 })
    .toArray();

  const products = docs.map((doc) => mapProductDoc(doc, categoriesById));
  return {
    currency,
    storeName,
    count: products.length,
    products,
  };
}

export async function getProductByIdOrSlugFromDb(
  idOrSlug: string
): Promise<{
  currency: string;
  storeName: string;
  product: CatalogProduct;
} | null> {
  const cleaned = idOrSlug.trim();
  if (!cleaned) return null;

  const source = getCatalogSource();
  if (source === "remote") {
    const catalog = await fetchRemoteCatalog(getRemoteBackendUrl());
    const found =
      catalog.products[cleaned] ??
      Object.values(catalog.products).find((p) => p.mongoId === cleaned);
    if (!found) return null;
    return {
      currency: catalog.currency,
      storeName: catalog.storeName || "Runway",
      product: found,
    };
  }
  if (source === "none") {
    throw new Error(
      "Missing MONGODB_URI or NEXT_PUBLIC_API_URL environment variable"
    );
  }

  const { db, currency, storeName, categoriesById } = await loadStoreMeta();
  const orConditions: Filter<ProductDoc>[] = [{ slug: cleaned }];
  if (ObjectId.isValid(cleaned)) {
    orConditions.push({ _id: new ObjectId(cleaned) });
  }

  const doc = await db.collection<ProductDoc>("products").findOne({
    status: "active",
    $or: orConditions,
  });

  if (!doc) return null;
  return {
    currency,
    storeName,
    product: mapProductDoc(doc, categoriesById),
  };
}

