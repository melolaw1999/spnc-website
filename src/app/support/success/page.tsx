import Link from "next/link";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata("售后工单回执", "SPNC 理想营养售后工单回执说明。", "/support/success");

export default function SupportSuccess() {
  return <main className="support-success">
    <div className="container narrow">
      <h1>这里没有可确认的提交回执</h1>
      <p className="lead detail-lead">成功提交后，原登记页面会显示工单编号。</p>
      <p>交易问题请在淘宝「我的订单」找到对应订单，再选择「联系卖家」或「退款／售后」。</p>
      <div className="actions">
        <Link className="btn" href="/support">返回售后登记</Link>
        <Link className="btn secondary" href="/compliance">返回合规资料申请</Link>
      </div>
    </div>
  </main>;
}
