"use client";
import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Notice, StatusBadge, Toggle } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { browserDb } from "@/lib/supabase/browser";
import { sendCommand, isSessionError } from "@/features/orders/client-api";

export type StockItem = { id: string; name: string; available: boolean };

/**
 * Productos del local para la barra. Otra persona puede agotar algo desde otro dispositivo: se vuelve a consultar cada minuto,
 * al volver a la pantalla y después de cada cambio propio.
 */
export function useVenueStock(venueId: string) {
  const [products, setProducts] = useState<StockItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    const { data, error } = await browserDb()
      .from("products")
      .select("id,name,available")
      .eq("venue_id", venueId)
      .eq("archived", false)
      .order("name");
    if (error) setFailed(true);
    else {
      setProducts(data);
      setFailed(false);
    }
  }, [venueId]);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void reload();
    };
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);
  const soldOut = new Set((products ?? []).filter((p) => !p.available).map((p) => p.id));
  return { products, soldOut, failed, reload };
}

export type VenueStock = ReturnType<typeof useVenueStock>;

/** Quién usa qué comando: administración tiene el de siempre; un empleado, el de la barra (migración 057). */
export const availabilityCommand = (venueId: string, productId: string, available: boolean, admin: boolean) =>
  sendCommand({ action: admin ? "product_availability" : "bar_availability", venueId, productId, available });

export function SoldOutSheet({
  open,
  onOpenChange,
  venueId,
  admin,
  stock,
  disabled,
  onSessionExpired,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venueId: string;
  admin: boolean;
  stock: VenueStock;
  disabled: boolean;
  onSessionExpired: () => void;
}) {
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const list = (stock.products ?? [])
    .filter((p) => p.name.toLocaleLowerCase("es").includes(query.trim().toLocaleLowerCase("es")))
    // Lo agotado primero: es lo que hay que devolver cuando vuelve a haber.
    .sort((a, b) => Number(a.available) - Number(b.available) || a.name.localeCompare(b.name, "es"));

  const set = async (product: StockItem, available: boolean) => {
    setPending((current) => ({ ...current, [product.id]: available }));
    setError("");
    try {
      await availabilityCommand(venueId, product.id, available, admin);
    } catch (e) {
      if (isSessionError(e)) onSessionExpired();
      else setError(`${product.name}: ${e instanceof Error ? e.message : "no se guardó el cambio."}`);
    } finally {
      await stock.reload();
      setPending(({ [product.id]: _done, ...rest }) => (void _done, rest));
    }
  };

  return (
    <Sheet cancel="Cerrar"
      open={open}
      onOpenChange={onOpenChange}
      title="Agotados"
      description="Lo que apagués deja de poder pedirse. Los pedidos ya hechos no cambian."
    >
      <div className="stack">
        {error && <Notice tone="danger">{error}</Notice>}
        {stock.failed && <Notice tone="warning">No pudimos consultar el menú. Revisá la conexión.</Notice>}
        {(stock.products?.length ?? 0) > 8 && (
          <label className="field search-field">
            <span>Buscar producto</span>
            <span className="row">
              <Search size={18} aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            </span>
          </label>
        )}
        {!stock.products && !stock.failed && <div className="sk" style={{ height: 120 }} aria-label="Consultando el menú" aria-busy="true" />}
        {stock.products && !list.length && <p className="muted">{query ? "Ningún producto con ese nombre." : "Este local todavía no tiene productos."}</p>}
        <div className="rows">
          {list.map((p) => {
            const available = p.id in pending ? pending[p.id] : p.available;
            return (
              <div className="r" key={p.id}>
                <div className="grow">
                  <Toggle
                    label={
                      <span className="row wrap">
                        <span>{p.name}</span>
                        {!available && <StatusBadge tone="warning">Agotado</StatusBadge>}
                      </span>
                    }
                    checked={available}
                    disabled={disabled || p.id in pending}
                    onChange={(next) => void set(p, next)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
