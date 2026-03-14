import { chromium, Browser, BrowserContext, Page } from "playwright";
import { NordstromCredentials } from "./auth.js";

// ---------------------------------------------------------------------------
// Public interfaces / data shapes
// ---------------------------------------------------------------------------

export interface Product {
  product_id: string;
  name: string;
  brand: string;
  price: number;
  sale_price?: number;
  currency: string;
  category: string;
  url: string;
  image_url?: string;
  rating?: number;
  review_count?: number;
  colors?: string[];
  sizes?: string[];
  in_stock: boolean;
}

export interface ProductDetail extends Product {
  description: string;
  features: string[];
  care_instructions?: string;
  style_number?: string;
  available_sizes: SizeAvailability[];
  images: string[];
}

export interface SizeAvailability {
  size: string;
  sku_id: string;
  in_stock: boolean;
  quantity?: number;
}

export interface BagItem {
  item_id: string;
  product_id: string;
  name: string;
  brand: string;
  price: number;
  sale_price?: number;
  currency: string;
  quantity: number;
  size?: string;
  color?: string;
  image_url?: string;
  url: string;
}

export interface Bag {
  items: BagItem[];
  subtotal: number;
  estimated_tax: number;
  estimated_total: number;
  currency: string;
  item_count: number;
}

export interface WishlistItem {
  item_id: string;
  product_id: string;
  name: string;
  brand: string;
  price: number;
  sale_price?: number;
  currency: string;
  image_url?: string;
  url: string;
  in_stock: boolean;
  date_added?: string;
}

export interface StoreInventory {
  store_id: string;
  store_name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  available: boolean;
  quantity?: number;
  size?: string;
}

export interface Order {
  order_number: string;
  order_date: string;
  status: string;
  total: number;
  currency: string;
  items: OrderItem[];
  shipping_address?: string;
  tracking_numbers?: string[];
}

export interface OrderItem {
  name: string;
  brand: string;
  price: number;
  quantity: number;
  size?: string;
  color?: string;
  image_url?: string;
}

export interface TrackingInfo {
  order_number: string;
  status: string;
  carrier?: string;
  tracking_number?: string;
  estimated_delivery?: string;
  tracking_events: TrackingEvent[];
}

export interface TrackingEvent {
  timestamp: string;
  location?: string;
  description: string;
}

// ---------------------------------------------------------------------------
// Stealth helpers
// ---------------------------------------------------------------------------

const USER_AGENTS = [
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
];

function randomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

async function humanDelay(min = 500, max = 1500): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) + min);
  await new Promise((r) => setTimeout(r, ms));
}

// ---------------------------------------------------------------------------
// Browser class
// ---------------------------------------------------------------------------

export class NordstromBrowser {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private loggedIn = false;
  private credentials: NordstromCredentials | null;

  constructor(credentials: NordstromCredentials | null = null) {
    this.credentials = credentials;
  }

  async init(): Promise<void> {
    this.browser = await chromium.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-blink-features=AutomationControlled",
        "--disable-infobars",
        "--window-size=1366,768",
      ],
    });

    this.context = await this.browser.newContext({
      userAgent: randomUserAgent(),
      viewport: { width: 1366, height: 768 },
      locale: "en-US",
      timezoneId: "America/New_York",
      extraHTTPHeaders: {
        "Accept-Language": "en-US,en;q=0.9",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      },
    });

    // Mask webdriver fingerprint
    await this.context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      Object.defineProperty(navigator, "plugins", { get: () => [1, 2, 3] });
      Object.defineProperty(navigator, "languages", {
        get: () => ["en-US", "en"],
      });
      // @ts-ignore
      window.chrome = { runtime: {} };
    });

    this.page = await this.context.newPage();

    // Block images and fonts for speed; allow CSS/JS
    await this.page.route("**/*.{woff,woff2,ttf,otf}", (route) => route.abort());
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.context = null;
      this.page = null;
    }
  }

  // -------------------------------------------------------------------------
  // Auth
  // -------------------------------------------------------------------------

  private async ensureLoggedIn(): Promise<void> {
    if (this.loggedIn) return;
    if (!this.credentials) {
      throw new Error(
        "Authentication required. Set NORDSTROM_EMAIL and NORDSTROM_PASSWORD environment variables."
      );
    }
    await this.login(this.credentials.email, this.credentials.password);
  }

  private async login(email: string, password: string): Promise<void> {
    const p = this.page!;
    await p.goto("https://www.nordstrom.com/signin", { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    // Accept cookies if prompt appears
    const cookieBtn = p.locator('[data-element="cookie-accept"], button:has-text("Accept")').first();
    if (await cookieBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await cookieBtn.click();
      await humanDelay();
    }

    // Email field
    const emailField = p.locator('input[name="username"], input[type="email"], #username').first();
    await emailField.waitFor({ timeout: 10000 });
    await emailField.fill(email);
    await humanDelay(300, 700);

    const passwordField = p.locator('input[name="password"], input[type="password"], #password').first();
    await passwordField.fill(password);
    await humanDelay(300, 700);

    const submitBtn = p.locator('button[type="submit"]').first();
    await submitBtn.click();

    // Wait for navigation or error
    await p.waitForTimeout(3000);

    const url = p.url();
    if (url.includes("signin") || url.includes("login")) {
      const errorMsg = await p
        .locator('[class*="error"], [role="alert"]')
        .first()
        .textContent()
        .catch(() => null);
      throw new Error(
        `Login failed: ${errorMsg ?? "Invalid credentials or CAPTCHA challenge encountered."}`
      );
    }

    this.loggedIn = true;
  }

  // -------------------------------------------------------------------------
  // Search products
  // -------------------------------------------------------------------------

  async searchProducts(
    query: string,
    category?: string,
    brand?: string
  ): Promise<Product[]> {
    const p = this.page!;

    const params = new URLSearchParams({ keyword: query });
    if (category) params.set("category", category);
    if (brand) params.set("brand", brand);

    const url = `https://www.nordstrom.com/sr?${params.toString()}`;
    await p.goto(url, { waitUntil: "domcontentloaded" });
    await humanDelay(1500, 2500);

    // Try to extract JSON-LD or window data first
    const jsonLd = await p.evaluate(() => {
      const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      for (const s of scripts) {
        try {
          const d = JSON.parse(s.textContent ?? "");
          if (d["@type"] === "ItemList" || Array.isArray(d?.itemListElement)) return d;
        } catch {}
      }
      return null;
    });

    if (jsonLd?.itemListElement?.length) {
      return this.parseJsonLdProducts(jsonLd.itemListElement);
    }

    // Fall back to DOM scraping
    return this.scrapeSearchResults(p, query, category ?? "", brand ?? "");
  }

  private parseJsonLdProducts(items: any[]): Product[] {
    return items.slice(0, 20).map((item: any, idx: number) => {
      const offer = item?.item?.offers ?? item?.offers ?? {};
      return {
        product_id: item?.item?.["@id"] ?? String(idx),
        name: item?.item?.name ?? item?.name ?? "Unknown",
        brand: item?.item?.brand?.name ?? "",
        price: parseFloat(offer.price ?? offer.highPrice ?? "0"),
        currency: offer.priceCurrency ?? "USD",
        category: item?.item?.category ?? "",
        url: item?.item?.url ?? item?.url ?? "",
        image_url: item?.item?.image?.[0] ?? item?.item?.image ?? "",
        in_stock: offer.availability !== "http://schema.org/OutOfStock",
      };
    });
  }

  private async scrapeSearchResults(
    p: Page,
    query: string,
    category: string,
    brand: string
  ): Promise<Product[]> {
    // Wait for product cards
    await p
      .locator('[data-element="product-grid"] article, [class*="product-grid"] article, article[class*="product"]')
      .first()
      .waitFor({ timeout: 8000 })
      .catch(() => {});

    return p.evaluate(
      ({ query, category, brand }) => {
        const cards = Array.from(
          document.querySelectorAll(
            'article[class*="product"], [data-element*="product"] article, [class*="product-card"]'
          )
        ).slice(0, 20);

        return cards.map((card, idx) => {
          const nameEl = card.querySelector('[class*="product-title"], h3, h2');
          const brandEl = card.querySelector('[class*="brand-name"], [class*="brand"]');
          const priceEl = card.querySelector('[class*="price"]');
          const linkEl = card.querySelector("a");
          const imgEl = card.querySelector("img");

          const priceText = priceEl?.textContent?.replace(/[^0-9.]/g, "") ?? "0";

          return {
            product_id: card.getAttribute("data-style-id") ?? String(idx),
            name: nameEl?.textContent?.trim() ?? "Unknown Product",
            brand: brandEl?.textContent?.trim() ?? brand ?? "",
            price: parseFloat(priceText) || 0,
            currency: "USD",
            category: category || query,
            url: linkEl?.href ?? "",
            image_url: imgEl?.src ?? "",
            in_stock: true,
          };
        });
      },
      { query, category, brand }
    );
  }

  // -------------------------------------------------------------------------
  // Get product detail
  // -------------------------------------------------------------------------

  async getProduct(productId: string): Promise<ProductDetail> {
    const p = this.page!;

    // productId may be a full URL or just the ID portion
    const url = productId.startsWith("http")
      ? productId
      : `https://www.nordstrom.com/s/product/${productId}`;

    await p.goto(url, { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    // Try JSON-LD
    const jsonLd = await p.evaluate(() => {
      const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      for (const s of scripts) {
        try {
          const d = JSON.parse(s.textContent ?? "");
          if (d["@type"] === "Product") return d;
        } catch {}
      }
      return null;
    });

    if (jsonLd) {
      return this.parseJsonLdDetail(jsonLd, p.url());
    }

    // DOM fallback
    return this.scrapeProductDetail(p, productId);
  }

  private parseJsonLdDetail(d: any, pageUrl: string): ProductDetail {
    const offer = Array.isArray(d.offers) ? d.offers[0] : d.offers ?? {};
    const images: string[] = Array.isArray(d.image)
      ? d.image
      : d.image
      ? [d.image]
      : [];

    return {
      product_id: d["@id"] ?? pageUrl,
      name: d.name ?? "Unknown",
      brand: d.brand?.name ?? "",
      price: parseFloat(offer.price ?? offer.highPrice ?? "0"),
      currency: offer.priceCurrency ?? "USD",
      category: d.category ?? "",
      url: pageUrl,
      image_url: images[0],
      images,
      rating: d.aggregateRating?.ratingValue,
      review_count: d.aggregateRating?.reviewCount,
      description: d.description ?? "",
      features: [],
      in_stock: offer.availability !== "http://schema.org/OutOfStock",
      available_sizes: [],
    };
  }

  private async scrapeProductDetail(p: Page, productId: string): Promise<ProductDetail> {
    return p.evaluate(
      ({ productId, pageUrl }) => {
        const name =
          document.querySelector("h1")?.textContent?.trim() ??
          document.querySelector('[class*="product-title"]')?.textContent?.trim() ??
          "Unknown";

        const brand =
          document.querySelector('[class*="brand-name"]')?.textContent?.trim() ?? "";

        const priceText =
          document
            .querySelector('[class*="sale-price"], [class*="regular-price"], [class*="price"]')
            ?.textContent?.replace(/[^0-9.]/g, "") ?? "0";

        const description =
          document.querySelector('[class*="description"], [data-element="description"]')
            ?.textContent?.trim() ?? "";

        const images = Array.from(document.querySelectorAll('[class*="product-image"] img'))
          .map((img) => (img as HTMLImageElement).src)
          .filter(Boolean);

        const sizes: string[] = Array.from(
          document.querySelectorAll('[class*="size-selector"] button, [data-element="size"] button')
        ).map((b) => b.textContent?.trim() ?? "");

        const sizeAvailability = sizes.map((size) => ({
          size,
          sku_id: "",
          in_stock: true,
        }));

        return {
          product_id: productId,
          name,
          brand,
          price: parseFloat(priceText) || 0,
          currency: "USD",
          category: "",
          url: pageUrl,
          image_url: images[0] ?? "",
          images,
          description,
          features: [],
          in_stock: true,
          available_sizes: sizeAvailability,
        };
      },
      { productId, pageUrl: p.url() }
    );
  }

  // -------------------------------------------------------------------------
  // Bag operations (requires auth)
  // -------------------------------------------------------------------------

  async getBag(): Promise<Bag> {
    await this.ensureLoggedIn();
    const p = this.page!;

    await p.goto("https://www.nordstrom.com/shopping-bag", { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    return p.evaluate(() => {
      const itemEls = Array.from(
        document.querySelectorAll('[class*="bag-item"], [data-element="bag-item"]')
      );

      const items = itemEls.map((el, idx) => {
        const nameEl = el.querySelector('[class*="product-name"], h3, h2');
        const brandEl = el.querySelector('[class*="brand-name"]');
        const priceEl = el.querySelector('[class*="price"]');
        const imgEl = el.querySelector("img");
        const linkEl = el.querySelector("a");
        const sizeEl = el.querySelector('[class*="size"]');
        const colorEl = el.querySelector('[class*="color"]');
        const qtyEl = el.querySelector('[class*="quantity"], select[name*="quantity"]');

        const priceText = priceEl?.textContent?.replace(/[^0-9.]/g, "") ?? "0";
        const qty = parseInt(
          (qtyEl as HTMLInputElement)?.value ??
            qtyEl?.textContent?.replace(/[^0-9]/g, "") ??
            "1"
        );

        return {
          item_id: el.getAttribute("data-item-id") ?? String(idx),
          product_id: el.getAttribute("data-product-id") ?? String(idx),
          name: nameEl?.textContent?.trim() ?? "Unknown",
          brand: brandEl?.textContent?.trim() ?? "",
          price: parseFloat(priceText) || 0,
          currency: "USD",
          quantity: qty || 1,
          size: sizeEl?.textContent?.trim(),
          color: colorEl?.textContent?.trim(),
          image_url: (imgEl as HTMLImageElement)?.src,
          url: (linkEl as HTMLAnchorElement)?.href ?? "",
        };
      });

      const subtotalEl = document.querySelector(
        '[class*="subtotal"], [data-element="subtotal"]'
      );
      const subtotalText = subtotalEl?.textContent?.replace(/[^0-9.]/g, "") ?? "0";
      const subtotal = parseFloat(subtotalText) || 0;

      return {
        items,
        subtotal,
        estimated_tax: 0,
        estimated_total: subtotal,
        currency: "USD",
        item_count: items.length,
      };
    });
  }

  async addToBag(
    productId: string,
    skuId: string,
    quantity: number
  ): Promise<{ success: boolean; message: string; bag_item_id?: string }> {
    await this.ensureLoggedIn();
    const p = this.page!;

    // Navigate to product page
    const url = productId.startsWith("http")
      ? productId
      : `https://www.nordstrom.com/s/product/${productId}`;

    await p.goto(url, { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    // Select size if skuId provided
    if (skuId) {
      const sizeBtn = p.locator(
        `button[data-sku-id="${skuId}"], [data-sku-id="${skuId}"]`
      );
      const sizeAvailable = await sizeBtn.isVisible({ timeout: 3000 }).catch(() => false);
      if (sizeAvailable) {
        await sizeBtn.click();
        await humanDelay(500, 1000);
      }
    }

    // Click Add to Bag
    const addBtn = p.locator(
      'button:has-text("Add to Bag"), button[data-element="add-to-bag"], [class*="add-to-bag"]'
    ).first();

    const addBtnVisible = await addBtn.isVisible({ timeout: 5000 }).catch(() => false);
    if (!addBtnVisible) {
      return { success: false, message: "Add to Bag button not found. Product may be out of stock." };
    }

    await addBtn.click();
    await humanDelay(1500, 2500);

    // Check for confirmation
    const confirmation = p.locator(
      '[class*="added-to-bag"], [data-element="bag-confirmation"]'
    );
    const confirmed = await confirmation.isVisible({ timeout: 5000 }).catch(() => false);

    return {
      success: confirmed,
      message: confirmed
        ? "Item successfully added to bag."
        : "Item may have been added — please verify bag contents.",
    };
  }

  async removeFromBag(
    itemId: string
  ): Promise<{ success: boolean; message: string }> {
    await this.ensureLoggedIn();
    const p = this.page!;

    await p.goto("https://www.nordstrom.com/shopping-bag", { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    const removeBtn = p.locator(
      `[data-item-id="${itemId}"] button[aria-label*="Remove"], [data-item-id="${itemId}"] [class*="remove"]`
    ).first();

    const visible = await removeBtn.isVisible({ timeout: 5000 }).catch(() => false);
    if (!visible) {
      // Try generic remove buttons
      const allRemove = p.locator('button:has-text("Remove"), [aria-label*="Remove item"]');
      const count = await allRemove.count();
      if (count === 0) {
        return { success: false, message: `Item ${itemId} not found in bag.` };
      }
      await allRemove.first().click();
    } else {
      await removeBtn.click();
    }

    await humanDelay(1000, 2000);
    return { success: true, message: "Item removed from bag." };
  }

  // -------------------------------------------------------------------------
  // Wishlist (requires auth)
  // -------------------------------------------------------------------------

  async getWishlist(): Promise<WishlistItem[]> {
    await this.ensureLoggedIn();
    const p = this.page!;

    await p.goto("https://www.nordstrom.com/wishlist", { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    return p.evaluate(() => {
      const cards = Array.from(
        document.querySelectorAll(
          '[class*="wishlist-item"], [data-element="wishlist-item"], [class*="saved-item"]'
        )
      );

      return cards.map((card, idx) => {
        const nameEl = card.querySelector('[class*="product-title"], h3, h2');
        const brandEl = card.querySelector('[class*="brand"]');
        const priceEl = card.querySelector('[class*="price"]');
        const imgEl = card.querySelector("img");
        const linkEl = card.querySelector("a");
        const priceText = priceEl?.textContent?.replace(/[^0-9.]/g, "") ?? "0";

        return {
          item_id: card.getAttribute("data-item-id") ?? String(idx),
          product_id: card.getAttribute("data-product-id") ?? String(idx),
          name: nameEl?.textContent?.trim() ?? "Unknown",
          brand: brandEl?.textContent?.trim() ?? "",
          price: parseFloat(priceText) || 0,
          currency: "USD",
          image_url: (imgEl as HTMLImageElement)?.src,
          url: (linkEl as HTMLAnchorElement)?.href ?? "",
          in_stock: !card.querySelector('[class*="out-of-stock"]'),
        };
      });
    });
  }

  async addToWishlist(
    productId: string
  ): Promise<{ success: boolean; message: string }> {
    await this.ensureLoggedIn();
    const p = this.page!;

    const url = productId.startsWith("http")
      ? productId
      : `https://www.nordstrom.com/s/product/${productId}`;

    await p.goto(url, { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    const wishlistBtn = p.locator(
      'button[aria-label*="Save"], button[aria-label*="Wishlist"], button[aria-label*="Favorite"], [class*="wishlist-btn"]'
    ).first();

    const visible = await wishlistBtn.isVisible({ timeout: 5000 }).catch(() => false);
    if (!visible) {
      return { success: false, message: "Save/Wishlist button not found on product page." };
    }

    await wishlistBtn.click();
    await humanDelay(1000, 2000);

    return { success: true, message: "Item saved to wishlist." };
  }

  // -------------------------------------------------------------------------
  // Inventory
  // -------------------------------------------------------------------------

  async checkInventory(
    productId: string,
    size?: string,
    zip?: string
  ): Promise<StoreInventory[]> {
    const p = this.page!;

    const url = productId.startsWith("http")
      ? productId
      : `https://www.nordstrom.com/s/product/${productId}`;

    await p.goto(url, { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    // Select size first if provided
    if (size) {
      const sizeBtn = p.locator(`button:has-text("${size}")`).first();
      const sizeVisible = await sizeBtn.isVisible({ timeout: 3000 }).catch(() => false);
      if (sizeVisible) {
        await sizeBtn.click();
        await humanDelay(500, 1000);
      }
    }

    // Look for "Check Store Availability" link
    const checkStoreBtn = p.locator(
      'button:has-text("Check Store"), a:has-text("Check Store"), [data-element="store-availability"]'
    ).first();

    const storeVisible = await checkStoreBtn.isVisible({ timeout: 3000 }).catch(() => false);
    if (storeVisible) {
      await checkStoreBtn.click();
      await humanDelay(1000, 2000);

      // Enter zip if provided
      if (zip) {
        const zipInput = p.locator('input[placeholder*="Zip"], input[name*="zip"]').first();
        const zipVisible = await zipInput.isVisible({ timeout: 3000 }).catch(() => false);
        if (zipVisible) {
          await zipInput.fill(zip);
          await p.keyboard.press("Enter");
          await humanDelay(1500, 2500);
        }
      }
    }

    // Scrape store results
    return p.evaluate(({ productId }) => {
      const storeEls = Array.from(
        document.querySelectorAll('[class*="store-result"], [data-element="store"]')
      );

      if (storeEls.length === 0) {
        // Return a generic result if no store modal found
        return [
          {
            store_id: "online",
            store_name: "Nordstrom.com",
            address: "",
            city: "",
            state: "",
            zip: "",
            phone: "",
            available: true,
            size: undefined,
          },
        ];
      }

      return storeEls.slice(0, 10).map((el, idx) => {
        const nameEl = el.querySelector('[class*="store-name"]');
        const addrEl = el.querySelector('[class*="address"]');
        const availEl = el.querySelector('[class*="availability"], [class*="available"]');

        return {
          store_id: el.getAttribute("data-store-id") ?? String(idx),
          store_name: nameEl?.textContent?.trim() ?? "Nordstrom",
          address: addrEl?.textContent?.trim() ?? "",
          city: "",
          state: "",
          zip: "",
          phone: "",
          available: !availEl?.textContent?.toLowerCase().includes("not available"),
        };
      });
    }, { productId });
  }

  // -------------------------------------------------------------------------
  // Orders (requires auth)
  // -------------------------------------------------------------------------

  async getOrders(limit = 10): Promise<Order[]> {
    await this.ensureLoggedIn();
    const p = this.page!;

    await p.goto("https://www.nordstrom.com/account/orders", { waitUntil: "domcontentloaded" });
    await humanDelay(1000, 2000);

    return p.evaluate(({ limit }) => {
      const orderEls = Array.from(
        document.querySelectorAll('[class*="order-card"], [data-element="order"]')
      ).slice(0, limit);

      return orderEls.map((el, idx) => {
        const orderNumEl = el.querySelector('[class*="order-number"]');
        const dateEl = el.querySelector('[class*="order-date"], [class*="date"]');
        const statusEl = el.querySelector('[class*="status"]');
        const totalEl = el.querySelector('[class*="total"]');
        const itemEls = Array.from(el.querySelectorAll('[class*="item"], [class*="product"]'));

        const totalText = totalEl?.textContent?.replace(/[^0-9.]/g, "") ?? "0";

        const items = itemEls.map((item) => {
          const nameEl = item.querySelector('[class*="name"], h3');
          const priceEl = item.querySelector('[class*="price"]');
          return {
            name: nameEl?.textContent?.trim() ?? "Unknown",
            brand: "",
            price: parseFloat(priceEl?.textContent?.replace(/[^0-9.]/g, "") ?? "0") || 0,
            quantity: 1,
          };
        });

        return {
          order_number: orderNumEl?.textContent?.trim() ?? String(idx),
          order_date: dateEl?.textContent?.trim() ?? "",
          status: statusEl?.textContent?.trim() ?? "Unknown",
          total: parseFloat(totalText) || 0,
          currency: "USD",
          items,
        };
      });
    }, { limit });
  }

  async trackOrder(orderNumber: string): Promise<TrackingInfo> {
    await this.ensureLoggedIn();
    const p = this.page!;

    await p.goto(
      `https://www.nordstrom.com/account/orders/${orderNumber}`,
      { waitUntil: "domcontentloaded" }
    );
    await humanDelay(1000, 2000);

    return p.evaluate(({ orderNumber }) => {
      const statusEl = document.querySelector('[class*="shipment-status"], [class*="order-status"]');
      const carrierEl = document.querySelector('[class*="carrier"]');
      const trackingEl = document.querySelector('[class*="tracking-number"]');
      const deliveryEl = document.querySelector('[class*="estimated-delivery"], [class*="delivery-date"]');

      const eventEls = Array.from(
        document.querySelectorAll('[class*="tracking-event"], [class*="shipment-event"]')
      );

      const events = eventEls.map((el) => {
        const timeEl = el.querySelector('[class*="time"], time');
        const locEl = el.querySelector('[class*="location"]');
        const descEl = el.querySelector('[class*="description"], [class*="event-name"]');
        return {
          timestamp: timeEl?.textContent?.trim() ?? "",
          location: locEl?.textContent?.trim(),
          description: descEl?.textContent?.trim() ?? "",
        };
      });

      return {
        order_number: orderNumber,
        status: statusEl?.textContent?.trim() ?? "Status unavailable",
        carrier: carrierEl?.textContent?.trim(),
        tracking_number: trackingEl?.textContent?.trim(),
        estimated_delivery: deliveryEl?.textContent?.trim(),
        tracking_events: events,
      };
    }, { orderNumber });
  }
}
