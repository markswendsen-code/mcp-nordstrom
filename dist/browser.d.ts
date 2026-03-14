import { NordstromCredentials } from "./auth.js";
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
export declare class NordstromBrowser {
    private browser;
    private context;
    private page;
    private loggedIn;
    private credentials;
    constructor(credentials?: NordstromCredentials | null);
    init(): Promise<void>;
    close(): Promise<void>;
    private ensureLoggedIn;
    private login;
    searchProducts(query: string, category?: string, brand?: string): Promise<Product[]>;
    private parseJsonLdProducts;
    private scrapeSearchResults;
    getProduct(productId: string): Promise<ProductDetail>;
    private parseJsonLdDetail;
    private scrapeProductDetail;
    getBag(): Promise<Bag>;
    addToBag(productId: string, skuId: string, quantity: number): Promise<{
        success: boolean;
        message: string;
        bag_item_id?: string;
    }>;
    removeFromBag(itemId: string): Promise<{
        success: boolean;
        message: string;
    }>;
    getWishlist(): Promise<WishlistItem[]>;
    addToWishlist(productId: string): Promise<{
        success: boolean;
        message: string;
    }>;
    checkInventory(productId: string, size?: string, zip?: string): Promise<StoreInventory[]>;
    getOrders(limit?: number): Promise<Order[]>;
    trackOrder(orderNumber: string): Promise<TrackingInfo>;
}
//# sourceMappingURL=browser.d.ts.map