import { afterEach, describe, expect, it, vi } from "vitest";
import { watchGalleryHistory } from "@/lib/gallery-history";

const choices = ["whey", "peanut", "cocoa"].map(id => ({ item: { id } }));

function openGallery(initial: unknown = "peanut") {
  const page = Object.assign(new EventTarget(), { history: { state: { spncHomeItem: initial } } });
  vi.stubGlobal("window", page);
  const committed = { current: 0 };
  const select = vi.fn((index: number) => { committed.current = index; });
  const stop = watchGalleryHistory(choices, committed, select);
  const show = (persisted: boolean) => page.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));
  const navigate = () => page.dispatchEvent(new Event("popstate"));
  return { page, committed, select, stop, show, navigate };
}

afterEach(() => { vi.unstubAllGlobals(); });

describe("首页选款与返回历史", () => {
  it("冷返回只在挂载时恢复，延迟到达的普通 pageshow 不取消新选择", () => {
    const { select, page, show, committed } = openGallery();
    expect(committed.current).toBe(1);
    page.history.state.spncHomeItem = "whey";
    show(false);
    expect(select.mock.calls).toEqual([[1]]);
  });

  it("同一个已显示的选项不重复写入，解码和转场可以继续", () => {
    const { select, show, navigate } = openGallery();
    show(false);
    show(true);
    navigate();
    expect(select.mock.calls).toEqual([[1]]);
  });

  it("从页面缓存和浏览历史回到其他有效商品时各恢复一次，移除监听后停止处理", () => {
    const { select, page, show, navigate, stop } = openGallery();
    page.history.state.spncHomeItem = "cocoa";
    show(true);
    navigate();
    page.history.state.spncHomeItem = "whey";
    navigate();
    stop();
    page.history.state.spncHomeItem = "peanut";
    show(true);
    navigate();
    expect(select.mock.calls).toEqual([[1], [2], [0]]);
  });

  it("缺失、无效或其他目录的商品键不能改变当前选项", () => {
    const { page, select, navigate, committed } = openGallery("unknown");
    for (const value of [null, undefined, 1, {}, ""]) {
      page.history.state.spncHomeItem = value;
      navigate();
    }
    expect(committed.current).toBe(0);
    expect(select).not.toHaveBeenCalled();
  });
});
