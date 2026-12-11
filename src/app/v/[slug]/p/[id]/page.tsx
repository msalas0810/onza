import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getVenue, getPublishedMenu } from "@/features/catalog/server/queries";
import { AddProduct } from "@/features/catalog/components/add-product";
import { Notice, Price, buttonClass } from "@/components/ui/primitives";
import { ProductImage } from "@/features/catalog/components/product-image";
import { productImageSrc } from "@/features/catalog/product-image-src";
import { CartDock } from "@/features/orders/components/cart-dock";

export const dynamic = "force-dynamic";
export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const venue = await getVenue(slug);
  if (venue.demo_listed === false) notFound();
  if (venue.open_state === "closed")
    return (
      <div className="page">
        <h1>{venue.name}</h1>
        <div style={{ marginTop: 16 }}>
          <Notice title="Cerrado">Este local no recibe pedidos ahora.</Notice>
        </div>
        <Link
          className={buttonClass({ variant: "secondary", className: "" })}
          style={{ marginTop: 16 }}
          href="/"
        >
          Explorar locales
        </Link>
      </div>
    );
  const { products } = await getPublishedMenu(venue.id);
  const product = products.find((p) => p.id === id);
  if (!product) notFound();
  const imageSrc = productImageSrc(product);
  return (
    <div className="page menu">
      <Link className="back" href={`/v/${slug}`}>
        <ChevronLeft size={16} aria-hidden="true" />
        {venue.name}
      </Link>
      <article className="product-page">
        {imageSrc && <ProductImage name={product.name} src={imageSrc} size="detail" eager />}
        <header className="product-head">
          <h1>{product.name}</h1>
          <p className="product-price">
            <span className="leader" aria-hidden="true" />
            <Price amount={product.price_minor} />
          </p>
        </header>
        {product.description && <p className="product-desc">{product.description}</p>}
        <dl className="spec">
          <div>
            <dt>Tamaño</dt>
            <dd>{product.size || "No informado"}</dd>
          </div>
          <div>
            <dt>Alérgenos</dt>
            <dd>{product.allergens}</dd>
          </div>
        </dl>
        <AddProduct product={product} venue={venue} detail />
      </article>
      <CartDock venueId={venue.id} />
    </div>
  );
}
