import { clutchAssets } from "@/lib/clutch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type MarketCoin = {
  id: string;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  last_updated: string;
};
export async function GET() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key)
    return Response.json({ status: "unavailable", reason: "Market feed is not configured.", coins: {} });
  try {
    const ids = clutchAssets.map((asset) => asset.coinGeckoId).join(",");
    const url = new URL("https://pro-api.coingecko.com/api/v3/coins/markets");
    url.searchParams.set("vs_currency", "usd");
    url.searchParams.set("ids", ids);
    url.searchParams.set("price_change_percentage", "24h");
    url.searchParams.set("sparkline", "false");
    const response = await fetch(url, {
      headers: { "x-cg-pro-api-key": key, accept: "application/json" },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error("CoinGecko market feed returned " + response.status);
    const data = (await response.json()) as MarketCoin[];
    const coins = Object.fromEntries(data.filter((coin) =>
      typeof coin.id === "string" && Number.isFinite(coin.current_price) &&
      typeof coin.last_updated === "string",
    ).map((coin) => [coin.id, {
      usd: coin.current_price,
      change24h: coin.price_change_percentage_24h,
      updatedAt: coin.last_updated,
    }]));
    return Response.json({ status: Object.keys(coins).length ? "live" : "unavailable", coins },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" } });
  } catch {
    return Response.json({ status: "unavailable", reason: "Market feed is temporarily unavailable.", coins: {} },
      { headers: { "Cache-Control": "public, s-maxage=30" } });
  }
}
