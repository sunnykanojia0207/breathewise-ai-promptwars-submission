import { cn } from "@/lib/cn";
import { ILLUSTRATIONS, type IllustrationName } from "@/components/art/catalog";

/**
 * One wrapper for every illustration in the product.
 *
 * Rules this component enforces:
 *  - artwork is always decorative (`alt=""`, `aria-hidden`), so nothing is lost
 *    when images fail to load or a screen reader skips them;
 *  - intrinsic width/height come from the catalogue, so the box is reserved;
 *  - the file is served straight from `public/illustrations` — no external host,
 *    no inline SVG duplicated per page, no runtime image API.
 */
export function Illustration({
  name,
  className,
  priority = false,
}: {
  name: IllustrationName;
  className?: string;
  priority?: boolean;
}) {
  const { width, height } = ILLUSTRATIONS[name];

  return (
    // eslint-disable-next-line @next/next/no-img-element -- static local SVG, no optimizer involved
    <img
      src={`/illustrations/${name}.svg`}
      alt=""
      aria-hidden="true"
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className={cn("block h-auto w-full select-none", className)}
    />
  );
}
