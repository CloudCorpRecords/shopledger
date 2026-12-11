# shopledger

Folsn store and catalogue reads: products, offers, beauty catalogue, ingredients, safety status. shopledger is a local forwarding client for the hosted MCP service at mcp.folsn.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`search_folsn_products`** — 폴슨(folsn)이 네이버 스마트스토어에서 직접 파는 상품을 상품 이름·옵션(용량·수량·색상·모델 번호)으로 찾습니다. Required: `query`.
- **`get_folsn_product_offer`** — 검색 결과의 sku(스마트스토어 상품 번호)로 폴슨 상품 한 건의 판매 조건을 가져옵니다: 판매가(원)·배송비·쿠폰(현재는 수집하지 않아 null)·묶음 수량과 개당 환산가·재고 상태·구매 주소·가격 기록 시각·출처. Required: `product_id`.
- **`search_catalog_products`** — 보유 원장별 상품 후보를 이름·브랜드·모델·바코드로 찾습니다. Required: `query`.
- **`get_catalog_product`** — 검색 결과의 productId로 허용된 상품 마스터 필드·출처·검증 상태를 조회합니다. Required: `product_id`.
- **`get_catalog_offers`** — 상품에 확인된 판매처 관측만 반환합니다. Required: `product_id`.
- **`search_beauty_products`** — 화장품 원장의 출처 미검증 상품 후보를 검색합니다. Required: `query`.
- **`get_beauty_product_detail`** — 출처 미검증 화장품 원장의 기본 정보만 조회합니다.
- **`compare_beauty_offers`** — 개별 원천 검증된 오퍼만 표시합니다.
- **`analyze_ingredients`** — 사용자가 직접 입력한 성분명을 분류합니다.
- **`verify_cosmetic_safety`** — 공개 검증 가능한 인허가·회수 원천이 없어 상태를 미확인으로 반환합니다. Required: `barcode_or_name`.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/shopledger mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "shopledger": {
      "command": "npx",
      "args": ["-y", "@reneturcios/shopledger", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/shopledger
docker run --rm ghcr.io/cloudcorprecords/shopledger search_folsn_products '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
shopledger search_folsn_products '{"query":"test query"}'
shopledger get_folsn_product_offer '{"product_id":"test product id"}'
shopledger --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `SHOPLEDGER_MCP_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://mcp.folsn.com/public/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so shopledger sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `shopledger error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The kept captured surface is 10 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
