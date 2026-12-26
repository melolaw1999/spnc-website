import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware, config } from "../../src/middleware";
import nextConfig from "../../next.config";

afterEach(() => vi.unstubAllEnvs());

function request(path: string, method: string, site?: string) {
  return new NextRequest("https://example.test" + path, {
    method,
    headers: site ? { "sec-fetch-site": site } : {},
  });
}

describe("受保护入口的浏览器边界", () => {
  it.each(["POST", "PATCH", "DELETE", "PUT"])("对明确的跨站 %s 请求返回不缓存的拒绝结果", async (method) => {
    const result = await middleware(request("/api/membership/access", method, "cross-site"));
    expect(result.status).toBe(403);
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(result.headers.get("set-cookie")).toBeNull();
  });

  it.each(["same-origin", "same-site", undefined])("保留正常会员入口和旧客户端 %s", async (site) => {
    const result = await middleware(request("/api/membership/access", "POST", site));
    expect(result.headers.get("x-middleware-next")).toBe("1");
    expect(result.headers.get("vercel-cdn-cache-control")).toBe("no-store");
    expect(result.headers.get("cdn-cache-control")).toBe("no-store");
  });

  it("正常导航保留管理员身份提示且不缓存", async () => {
    vi.stubEnv("ADMIN_USERNAME", "local-test");
    vi.stubEnv("ADMIN_PASSWORD", "local-test-only");
    const result = await middleware(request("/admin/tickets", "GET", "cross-site"));
    expect(result.status).toBe(401);
    expect(result.headers.get("www-authenticate")).toContain("Basic");
    expect(result.headers.get("cache-control")).toContain("private");
    expect(result.headers.get("referrer-policy")).toBe("no-referrer");
    expect(result.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("管理写入仍需经过原授权逻辑", async () => {
    vi.stubEnv("ADMIN_USERNAME", "local-test");
    vi.stubEnv("ADMIN_PASSWORD", "local-test-only");
    expect((await middleware(request("/api/admin/compliance", "POST", "same-origin"))).status).toBe(401);
    expect((await middleware(request("/api/admin/compliance", "POST", "cross-site"))).status).toBe(403);
  });

  it("不把公开工单、合规以及黑算盘纳入会员和管理中间件", () => {
    expect(config.matcher).toEqual([
      "/admin/tickets/:path*", "/admin/compliance/:path*", "/api/admin/:path*",
      "/membership/:path*", "/admin/membership/:path*", "/api/membership/:path*",
    ]);
  });
});

it("公开页面限制对象嵌入、框架来源及基础地址，保留原安全头", async () => {
  const rules = await nextConfig.headers!();
  const general = rules.find((rule) => rule.source === "/(.*)");
  expect(general?.headers).toContainEqual({ key: "X-Content-Type-Options", value: "nosniff" });
  const rule = rules.find((item) => item.headers.some((h) => h.key === "Content-Security-Policy"));
  expect(rule?.headers).toContainEqual({
    key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
  });
});
