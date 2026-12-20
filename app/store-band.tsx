import type { Store } from "@/lib/data";
import { BRAND_NAME } from "@/lib/theme";

const LOGO: Partial<Record<Store["brand"], { src: string; alt: string; w: number; h: number }>> = {
  DQ: { src: "/brand/dq-logo.png", alt: "Dairy Queen Grill & Chill", w: 400, h: 298 },
  Bojangles: { src: "/brand/bojangles-logo.png", alt: "Bojangles", w: 480, h: 166 },
  AEI: { src: "/brand/exxon-logo.png", alt: "Exxon", w: 360, h: 195 },
};

/** Brand-colored header for a page about one store or one brand's stores. */
export function StoreBand({ brand, title, sub }: { brand: Store["brand"]; title: string; sub?: string }) {
  const logo = LOGO[brand];
  return (
    <div className="store-band">
      {logo ? (
        <img className="band-logo" src={logo.src} alt={logo.alt} width={logo.w} height={logo.h} />
      ) : (
        <span className="band-mark">{BRAND_NAME[brand]}</span>
      )}
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
    </div>
  );
}
