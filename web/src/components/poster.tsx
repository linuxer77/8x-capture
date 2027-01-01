import Image from "next/image";

/**
 * A video's picture, filling the box it's in. It's asked for the way the player asks for it:
 * otherwise the browser keeps a copy that the player isn't allowed to show, and the video opens black.
 */
export function Poster({ shareId }: { shareId: string }) {
  return (
    <Image src={`/api/v1/share/${shareId}/poster`} alt="" fill unoptimized crossOrigin="anonymous" className="object-cover" />
  );
}
