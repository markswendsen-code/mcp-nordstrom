# mcp-nordstrom MCP Connector

Build an MCP (Model Context Protocol) connector for Nordstrom retail.

## Requirements:
1. TypeScript with @modelcontextprotocol/sdk
2. Tools for: product search, store lookup, order status check
3. package.json with @striderlabs/mcp-nordstrom namespace
4. README.md with installation and usage
5. Build to dist/index.js with esbuild

## Structure:
- src/index.ts - main MCP server
- package.json - npm package config
- README.md - documentation
- tsconfig.json - TypeScript config

## Example package.json:
{
  "name": "@striderlabs/mcp-nordstrom",
  "version": "1.0.0",
  "description": "MCP connector for Nordstrom",
  "main": "dist/index.js",
  "bin": {"mcp-nordstrom": "dist/index.js"},
  "scripts": {"build": "esbuild src/index.ts --bundle --platform=node --outfile=dist/index.js --format=cjs"},
  "dependencies": {"@modelcontextprotocol/sdk": "^1.0.0"},
  "devDependencies": {"esbuild": "^0.20.0", "typescript": "^5.0.0"}
}

Build it, test it compiles, create the npm tarball.
