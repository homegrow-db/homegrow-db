import { Dna } from "lucide-react";
import { useState } from "react";
import { getStrainImageUrl } from "../api/strains";

export default function StrainThumbnail({ id }: { id: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="strain-tile-img">
      {failed ? <Dna size={40} aria-hidden="true" /> : (
        <img src={getStrainImageUrl(id, "thumb")} alt="" loading="lazy" onError={() => setFailed(true)} />
      )}
    </div>
  );
}
