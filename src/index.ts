#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { NordstromBrowser } from "./browser.js";
import { loadCredentials } from "./auth.js";

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

const SearchProductsSchema = z.object({
  query: z.string().describe("Search query (e.g. 'black dress', 'running shoes')"),
  category: z.string().optional().describe("Category filter (e.g. 'women', 'men', 'shoes')"),
  brand: z.string().optional().describe("Brand filter (e.g. 'Nike', 'Nordstrom')"),
});

const GetProductSchema = z.object({
  product_id: z
    .string()
    .describe("Product ID from search results or full Nordstrom product URL"),
});

const AddToBagSchema = z.object({
  product_id: z.string().describe("Product ID or full product URL"),
  sku_id: z.string().optional().default("").describe("SKU ID for a specific size/color variant"),
  quantity: z.number().int().min(1).default(1).describe("Quantity to add"),
});

const RemoveFromBagSchema = z.object({
  item_id: z.string().describe("Bag item ID from get_bag results"),
});

const AddToWishlistSchema = z.object({
  product_id: z.string().describe("Product ID or full product URL to save"),
});

const CheckInventorySchema = z.object({
  product_id: z.string().describe("Product ID or full product URL"),
  size: z.string().optional().describe("Size to check (e.g. 'M', '10', '32x32')"),
  zip: z.string().optional().describe("ZIP code to find nearby stores"),
});

const GetOrdersSchema = z.object({
  limit: z.number().int().min(1).max(50).optional().default(10).describe("Max number of orders to return"),
});

const TrackOrderSchema = z.object({
  order_number: z.string().describe("Nordstrom order number"),
});

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------

const TOOLS = [
  {
    name: "search_products",
    description:
      "Search Nordstrom merchandise by keyword, category, or brand. Returns a list of products with pricing, availability, and direct URLs.",
    inputSchema: {
      type: "object" as const,
      properties: {
        query: { type: "string", description: "Search query (e.g. 'black dress', 'running shoes')" },
        category: { type: "string", description: "Category filter (e.g. 'women', 'men', 'shoes')" },
        brand: { type: "string", description: "Brand filter (e.g. 'Nike', 'Nordstrom')" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_product",
    description:
      "Get full product details including description, features, available sizes, images, and pricing for a specific Nordstrom item.",
    inputSchema: {
      type: "object" as const,
      properties: {
        product_id: {
          type: "string",
          description: "Product ID from search results or full Nordstrom product URL",
        },
      },
      required: ["product_id"],
    },
  },
  {
    name: "add_to_bag",
    description:
      "Add an item to the Nordstrom shopping bag. Requires authentication via NORDSTROM_EMAIL and NORDSTROM_PASSWORD environment variables.",
    inputSchema: {
      type: "object" as const,
      properties: {
        product_id: { type: "string", description: "Product ID or full product URL" },
        sku_id: { type: "string", description: "SKU ID for a specific size/color variant" },
        quantity: { type: "number", description: "Quantity to add, default 1" },
      },
      required: ["product_id"],
    },
  },
  {
    name: "get_bag",
    description:
      "View the current Nordstrom shopping bag contents, subtotal, and estimated total. Requires authentication.",
    inputSchema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "remove_from_bag",
    description:
      "Remove an item from the Nordstrom shopping bag by item ID. Requires authentication.",
    inputSchema: {
      type: "object" as const,
      properties: {
        item_id: { type: "string", description: "Bag item ID from get_bag results" },
      },
      required: ["item_id"],
    },
  },
  {
    name: "get_wishlist",
    description:
      "View saved items in the Nordstrom wishlist. Requires authentication.",
    inputSchema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "add_to_wishlist",
    description:
      "Save an item to the Nordstrom wishlist / Favorites. Requires authentication.",
    inputSchema: {
      type: "object" as const,
      properties: {
        product_id: { type: "string", description: "Product ID or full product URL to save" },
      },
      required: ["product_id"],
    },
  },
  {
    name: "check_inventory",
    description:
      "Check product availability at Nordstrom stores near a given ZIP code, for a specific size.",
    inputSchema: {
      type: "object" as const,
      properties: {
        product_id: { type: "string", description: "Product ID or full product URL" },
        size: { type: "string", description: "Size to check (e.g. 'M', '10', '32x32')" },
        zip: { type: "string", description: "ZIP code to find nearby stores" },
      },
      required: ["product_id"],
    },
  },
  {
    name: "get_orders",
    description:
      "View Nordstrom order history including order number, date, status, and items. Requires authentication.",
    inputSchema: {
      type: "object" as const,
      properties: {
        limit: { type: "number", description: "Max number of orders to return, default 10" },
      },
      required: [],
    },
  },
  {
    name: "track_order",
    description:
      "Track a Nordstrom shipment by order number. Returns status, carrier, tracking number, estimated delivery, and tracking events. Requires authentication.",
    inputSchema: {
      type: "object" as const,
      properties: {
        order_number: { type: "string", description: "Nordstrom order number" },
      },
      required: ["order_number"],
    },
  },
];

// ---------------------------------------------------------------------------
// MCP Server
// ---------------------------------------------------------------------------

const server = new Server(
  { name: "nordstrom", version: "1.0.0" },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: TOOLS };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  const credentials = loadCredentials();
  const browser = new NordstromBrowser(credentials);

  try {
    await browser.init();

    switch (name) {
      case "search_products": {
        const params = SearchProductsSchema.parse(args);
        const results = await browser.searchProducts(params.query, params.category, params.brand);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(results, null, 2) }],
        };
      }

      case "get_product": {
        const params = GetProductSchema.parse(args);
        const result = await browser.getProduct(params.product_id);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "add_to_bag": {
        const params = AddToBagSchema.parse(args);
        const result = await browser.addToBag(params.product_id, params.sku_id, params.quantity);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "get_bag": {
        const result = await browser.getBag();
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "remove_from_bag": {
        const params = RemoveFromBagSchema.parse(args);
        const result = await browser.removeFromBag(params.item_id);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "get_wishlist": {
        const result = await browser.getWishlist();
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "add_to_wishlist": {
        const params = AddToWishlistSchema.parse(args);
        const result = await browser.addToWishlist(params.product_id);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "check_inventory": {
        const params = CheckInventorySchema.parse(args);
        const result = await browser.checkInventory(params.product_id, params.size, params.zip);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "get_orders": {
        const params = GetOrdersSchema.parse(args);
        const result = await browser.getOrders(params.limit);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      case "track_order": {
        const params = TrackOrderSchema.parse(args);
        const result = await browser.trackOrder(params.order_number);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              error: true,
              tool: name,
              message,
              hint: "Ensure nordstrom.com is reachable. Authenticated tools require NORDSTROM_EMAIL and NORDSTROM_PASSWORD environment variables.",
            },
            null,
            2
          ),
        },
      ],
      isError: true,
    };
  } finally {
    await browser.close();
  }
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal error starting mcp-nordstrom server:", error);
  process.exit(1);
});
