import { decodeXssEntities } from "./decode-xss-entities";

/**
 * The alternative text of an image is optional in the API (stored as ""). Wherever an image is
 * shown, the stored text wins; when it is empty the alt is derived from the context below.
 * Exactly these fallbacks are the contract the public site (M5) must reuse.
 */

function written(alt: string | null | undefined): string {
  return decodeXssEntities(alt).trim();
}

/** Project cover → «Portada de {título}». */
function coverAlt(alt: string | null | undefined, projectTitle: string | null | undefined): string {
  const title = decodeXssEntities(projectTitle).trim();
  return written(alt) || (title ? `Portada de ${title}` : "Portada del proyecto");
}

/** Client logo → «Logo de {cliente}». */
function logoAlt(alt: string | null | undefined, clientName: string | null | undefined): string {
  const client = decodeXssEntities(clientName).trim();
  return written(alt) || (client ? `Logo de ${client}` : "Logo del cliente");
}

/** Gallery image → «{título}, imagen N», N being its 1-based position in the gallery. */
function galleryImageAlt(
  alt: string | null | undefined,
  projectTitle: string | null | undefined,
  index: number,
): string {
  const title = decodeXssEntities(projectTitle).trim();
  return (
    written(alt) || (title ? `${title}, imagen ${index + 1}` : `Imagen ${index + 1} del proyecto`)
  );
}

/** Service cover → «{nombre}». */
function serviceCoverAlt(
  alt: string | null | undefined,
  serviceName: string | null | undefined,
): string {
  const name = decodeXssEntities(serviceName).trim();
  return written(alt) || name || "Portada del servicio";
}

export { coverAlt, logoAlt, galleryImageAlt, serviceCoverAlt };
