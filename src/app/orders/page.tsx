import { OrderList } from "@/features/orders/components/order-list";
export default function Page() {
  return (
    <div className="page">
      <div className="page-head">
        <h1 className="title-dot">Pedidos</h1>
      </div>
      <OrderList />
    </div>
  );
}
