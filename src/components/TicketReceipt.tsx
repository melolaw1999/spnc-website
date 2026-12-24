export function TicketReceipt({ ticketId }: { ticketId: string }) {
  return <section className="support-form" aria-labelledby="ticket-received-title">
    <h2 id="ticket-received-title" tabIndex={-1} ref={(heading) => { heading?.focus(); }}>资料已收到</h2>
    <p className="ticket-number">工单编号 <strong>{ticketId}</strong></p>
    <p>请保存工单编号。工作人员核验后会通过你填写的联系方式沟通。</p>
    <p>交易问题请在淘宝「我的订单」找到对应订单，再选择「联系卖家」或「退款／售后」。</p>
  </section>;
}
