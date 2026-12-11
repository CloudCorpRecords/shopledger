# Changelog

## 0.1.0 (2026-12-10)

- First release: a forwarding client for the hosted com.folsn.mcp/own-store-products MCP server (v0.1.0). All captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `search_folsn_products`, `get_folsn_product_offer`, `search_catalog_products`, `get_catalog_product`, `get_catalog_offers`, `search_beauty_products`, `get_beauty_product_detail`, `compare_beauty_offers`, `analyze_ingredients`, `verify_cosmetic_safety` — the kept captured surface, 10 tools.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `shopledger error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The registry record declares no headers on the remote, so no auth header is ever sent.
