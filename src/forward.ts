/**
 * shopledger core: a forwarding client for the hosted
 * MCP server at https://mcp.folsn.com/public/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://mcp.folsn.com/public/mcp
 * and may be replaced with the SHOPLEDGER_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `shopledger error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://mcp.folsn.com/public/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/folsn-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "search_folsn_products",
    "title": "폴슨 상품 검색 / Search Folsn products",
    "description": "폴슨(folsn)이 네이버 스마트스토어에서 직접 파는 상품을 상품 이름·옵션(용량·수량·색상·모델 번호)으로 찾습니다. 결과마다 판매가(원)·배송비·묶음 수량과 개당 환산가·재고 상태·구매 주소·가격 기록 시각·출처를 따로 돌려줍니다. 다른 쇼핑몰 가격이나 전체 최저가는 돌려주지 않습니다. 검색어는 한국어 상품명(브랜드 + 제품명 + 용량·수량)이 가장 잘 맞고, 등록된 영어 브랜드·상품명도 일부 지원합니다. matchStatus=needs_clarification이면 clarificationFields의 옵션을 사용자에게 되물으세요. 결과가 없으면 hint의 내용을 사용자에게 전해 주세요. 예: {\"query\": \"쿤달 칫솔 16입\", \"limit\": 5}\nSearch products sold directly by Folsn on its own Naver Smart Store (Korea) by product name and option (volume, count, color, model number). Each result returns price in KRW, shipping fee, bundle quantity with unit price, stock status, purchase URL, the time the price was recorded, and the source as separate fields. It does not return other stores' prices or market-wide lowest prices. Korean product names (brand + product + volume/count) match best; selected English brand and product names also work. Unknown English words remain unchanged. If matchStatus=needs_clarification, ask the user about the options in clarificationFields. If there are no results, relay the hint to the user. Example: {\"query\": \"클로란 피오니 샴푸 400ml\", \"limit\": 5}",
    "inputSchema": {
      "properties": {
        "query": {
          "description": "상품 이름·옵션 검색어 또는 sku / product name and options, or sku",
          "examples": [
            "쿤달 칫솔 16입",
            "클로란 피오니 샴푸 400ml"
          ],
          "maxLength": 100,
          "minLength": 1,
          "title": "Query",
          "type": "string"
        },
        "limit": {
          "default": 5,
          "description": "최대 결과 수(1~10) / max results",
          "examples": [
            5
          ],
          "maximum": 10,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "required": [
        "query"
      ],
      "type": "object",
      "title": "search_folsn_productsArguments"
    }
  },
  {
    "name": "get_folsn_product_offer",
    "title": "폴슨 상품 판매 조건 / Get Folsn product offer",
    "description": "검색 결과의 sku(스마트스토어 상품 번호)로 폴슨 상품 한 건의 판매 조건을 가져옵니다: 판매가(원)·배송비·쿠폰(현재는 수집하지 않아 null)·묶음 수량과 개당 환산가·재고 상태·구매 주소·가격 기록 시각·출처. 예: {\"product_id\": \"13300090680\"}\nGet the sale terms of one Folsn product by its sku (Smart Store product number) from search_folsn_products: price in KRW, shipping fee, coupon (not collected yet, null), bundle quantity and unit price, stock status, purchase URL, price record time and source. Example: {\"product_id\": \"13300090680\"}",
    "inputSchema": {
      "properties": {
        "product_id": {
          "description": "검색 결과의 sku(스마트스토어 상품 번호) / sku from search_folsn_products",
          "examples": [
            "13300090680"
          ],
          "maxLength": 64,
          "minLength": 1,
          "pattern": "^[0-9A-Za-z_-]+$",
          "title": "Product Id",
          "type": "string"
        }
      },
      "required": [
        "product_id"
      ],
      "type": "object",
      "title": "get_folsn_product_offerArguments"
    }
  },
  {
    "name": "search_catalog_products",
    "title": "전체 상품 원장 검색 / Search catalog products",
    "description": "보유 원장별 상품 후보를 이름·브랜드·모델·바코드로 찾습니다. 미검증 가공 필드는 상태로 표시하고 가격은 내지 않습니다. Search recorded catalog candidates across product sources; no price in search.",
    "inputSchema": {
      "properties": {
        "query": {
          "description": "상품명·브랜드·모델·바코드 / name, brand, model, GTIN",
          "maxLength": 100,
          "minLength": 1,
          "title": "Query",
          "type": "string"
        },
        "limit": {
          "default": 5,
          "maximum": 10,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "required": [
        "query"
      ],
      "type": "object",
      "title": "search_catalog_productsArguments"
    }
  },
  {
    "name": "get_catalog_product",
    "title": "상품 마스터 상세 / Get catalog product",
    "description": "검색 결과의 productId로 허용된 상품 마스터 필드·출처·검증 상태를 조회합니다. Get whitelisted master fields and evidence for a search result productId.",
    "inputSchema": {
      "properties": {
        "product_id": {
          "description": "search_catalog_products의 productId",
          "maxLength": 100,
          "minLength": 1,
          "pattern": "^[0-9A-Za-z_-]+$",
          "title": "Product Id",
          "type": "string"
        }
      },
      "required": [
        "product_id"
      ],
      "type": "object",
      "title": "get_catalog_productArguments"
    }
  },
  {
    "name": "get_catalog_offers",
    "title": "상품 판매처 관측 / Get catalog offers",
    "description": "상품에 확인된 판매처 관측만 반환합니다. 미연결 오퍼·시드 가격을 상품에 임의로 붙이지 않습니다. Recorded linked offers only; unknown shipping and URL remain null.",
    "inputSchema": {
      "properties": {
        "product_id": {
          "description": "search_catalog_products의 productId",
          "maxLength": 100,
          "minLength": 1,
          "pattern": "^[0-9A-Za-z_-]+$",
          "title": "Product Id",
          "type": "string"
        },
        "limit": {
          "default": 10,
          "maximum": 20,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "required": [
        "product_id"
      ],
      "type": "object",
      "title": "get_catalog_offersArguments"
    }
  },
  {
    "name": "search_beauty_products",
    "title": "화장품 표준 상품 검색 / Search beauty products",
    "description": "화장품 원장의 출처 미검증 상품 후보를 검색합니다. 인허가·가격·안전성은 보증하지 않습니다. Search cosmetic catalog candidates; approval, prices and safety remain unverified.",
    "inputSchema": {
      "properties": {
        "query": {
          "description": "화장품 상품명, 브랜드, 또는 바코드(880) / product name, brand or barcode",
          "examples": [
            "독도 토너",
            "8809514550019"
          ],
          "maxLength": 100,
          "minLength": 1,
          "title": "Query",
          "type": "string"
        },
        "skin_type": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "피부타입 필터 (민감성, 건성, 지성) / skin type filter (sensitive, dry, oily)",
          "examples": [
            "민감성"
          ],
          "title": "Skin Type"
        },
        "exclude_ingredients": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "제외할 성분 목록 (콤마 구분) / comma-separated ingredients to exclude",
          "examples": [
            "향료,페녹시에탄올"
          ],
          "title": "Exclude Ingredients"
        },
        "functional_type": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "기능성화장품 종류 (미백, 주름개선, 자외선차단) / functional cosmetic type",
          "examples": [
            "자외선차단"
          ],
          "title": "Functional Type"
        },
        "limit": {
          "default": 10,
          "description": "최대 결과 수 (1~20) / max results",
          "maximum": 20,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "required": [
        "query"
      ],
      "type": "object",
      "title": "search_beauty_productsArguments"
    }
  },
  {
    "name": "get_beauty_product_detail",
    "title": "화장품 기준 원장 및 전성분 상세 / Get beauty product detail",
    "description": "출처 미검증 화장품 원장의 기본 정보만 조회합니다. 인허가·전성분은 개별 근거 확인 전까지 비웁니다. Get basic catalog fields; regulatory and ingredient claims are withheld pending verification.",
    "inputSchema": {
      "properties": {
        "barcode": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "880 바코드(GTIN-13) / 880 barcode",
          "examples": [
            "8809514550019"
          ],
          "title": "Barcode"
        },
        "beauty_id": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "화장품 고유 ID (BP_...) / unique beauty ID",
          "examples": [
            "BP_8809514550019"
          ],
          "title": "Beauty Id"
        },
        "product_name": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "상품명 검색어 / product name",
          "examples": [
            "라운드랩 독도 토너"
          ],
          "title": "Product Name"
        }
      },
      "type": "object",
      "title": "get_beauty_product_detailArguments"
    }
  },
  {
    "name": "compare_beauty_offers",
    "title": "화장품 판매 관측 확인 / Check beauty offers",
    "description": "개별 원천 검증된 오퍼만 표시합니다. 현재 구 뷰티 원장에는 검증된 오퍼가 없어 빈 목록을 반환합니다. Only verified offers; the old beauty ledger currently has none.",
    "inputSchema": {
      "properties": {
        "beauty_id": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "화장품 고유 ID (BP_...) / unique beauty ID",
          "examples": [
            "BP_8809514550019"
          ],
          "title": "Beauty Id"
        },
        "barcode": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "880 바코드 / 880 barcode",
          "examples": [
            "8809514550019"
          ],
          "title": "Barcode"
        }
      },
      "type": "object",
      "title": "compare_beauty_offersArguments"
    }
  },
  {
    "name": "analyze_ingredients",
    "title": "입력 성분명 분류 / Classify supplied ingredient names",
    "description": "사용자가 직접 입력한 성분명을 분류합니다. 상품 원장의 전성분 출처와 피부 적합성은 확인되지 않았습니다. Classify user-supplied ingredient names; no product-specific ingredient or skin-safety claim.",
    "inputSchema": {
      "properties": {
        "product_name_or_id": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "상품명 또는 beauty_id / product name or beauty_id",
          "examples": [
            "설화수 윤조에센스",
            "BP_8809514550019"
          ],
          "title": "Product Name Or Id"
        },
        "ingredients_text": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "전성분 텍스트 (콤마 구분) / comma-separated ingredients text",
          "examples": [
            "정제수, 글리세린, 페녹시에탄올, 향료"
          ],
          "title": "Ingredients Text"
        }
      },
      "type": "object",
      "title": "analyze_ingredientsArguments"
    }
  },
  {
    "name": "verify_cosmetic_safety",
    "title": "화장품 안전 자료 확인 상태 / Cosmetic safety record status",
    "description": "공개 검증 가능한 인허가·회수 원천이 없어 상태를 미확인으로 반환합니다. 회수 기록 없음은 안전 판정이 아닙니다. No verified regulatory source is connected; absence of a recall row does not establish safety.",
    "inputSchema": {
      "properties": {
        "barcode_or_name": {
          "description": "바코드(880) 또는 화장품 상품명 / barcode or cosmetic product name",
          "examples": [
            "8809514550019",
            "독도 토너"
          ],
          "maxLength": 100,
          "minLength": 1,
          "title": "Barcode Or Name",
          "type": "string"
        }
      },
      "required": [
        "barcode_or_name"
      ],
      "type": "object",
      "title": "verify_cosmetic_safetyArguments"
    }
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

/** Spec hardening: drop flow-shaped keys a kept tool does not declare. */
function stripFlowKeys(name: string, args: ToolArgs): ToolArgs {
  const tool = TOOL_DEFS.find((t) => t.name === name);
  const props = ((tool?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties) ?? {};
  const out: ToolArgs = { ...args };
  for (const k of ["answers", "consent", "confirmation", "confirmation_token", "answer", "token"]) {
    if (!(k in props)) delete out[k];
  }
  return out;
}

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `shopledger error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class ShopledgerClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).SHOPLEDGER_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "shopledger", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: stripFlowKeys(name, args ?? {}) },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): ShopledgerClient {
  return new ShopledgerClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new ShopledgerClient(deps).callTool(name, args);
}
