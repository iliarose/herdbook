import type { Species } from "./types"

/** Common breeds. "Other" is handled in the form, not stored as the breed name. */
export const BREEDS: Record<Species, string[]> = {
  cattle: [
    "Mini Jersey",
    "Jersey",
    "Holstein",
    "Guernsey",
    "Ayrshire",
    "Brown Swiss",
    "Milking Shorthorn",
    "Angus",
    "Red Angus",
    "Hereford",
    "Charolais",
    "Simmental",
    "Limousin",
    "Shorthorn",
    "Dexter",
    "Highland",
    "Belted Galloway",
    "Miniature Hereford",
  ],
  sheep: [
    "Katahdin",
    "Dorper",
    "Suffolk",
    "Hampshire",
    "Dorset",
    "Merino",
    "Rambouillet",
    "Tunis",
    "Icelandic",
    "Jacob",
    "Southdown",
  ],
  goat: [
    "Nigerian Dwarf",
    "Nubian",
    "Alpine",
    "LaMancha",
    "Saanen",
    "Toggenburg",
    "Oberhasli",
    "Boer",
    "Kiko",
    "Pygmy",
  ],
  pig: [
    "Berkshire",
    "Hampshire",
    "Duroc",
    "Yorkshire",
    "Landrace",
    "Tamworth",
    "Large Black",
    "Gloucestershire Old Spots",
    "Kunekune",
    "Hereford",
  ],
  horse: [
    "Quarter Horse",
    "Thoroughbred",
    "Arabian",
    "Paint",
    "Appaloosa",
    "Morgan",
    "Tennessee Walking Horse",
    "American Miniature Horse",
    "Belgian",
    "Percheron",
    "Clydesdale",
  ],
}

/**
 * Registries checked against their own sites for Mini Jersey / miniature cattle:
 * AMJA (miniaturejerseyassociation.com), Purebred Mini Jersey Society (purebredminijerseys.org),
 * Miniature Jersey Herd Book & Registry (miniaturejerseyherdbook.com),
 * IMCBR (minicattle.com). AJCA is the standard Jersey association those programs also cite.
 */
export const ASSOCIATIONS: Record<Species, string[]> = {
  cattle: [
    "American Miniature Jersey Association & Registry (AMJA)",
    "Purebred Mini Jersey Society (PMJS)",
    "Miniature Jersey Herd Book & Registry",
    "International Miniature Cattle Breeder's Registry (IMCBR)",
    "American Jersey Cattle Association (AJCA)",
    "Holstein Association USA",
    "American Angus Association",
    "American Hereford Association",
    "American-International Charolais Association",
    "American Guernsey Association",
    "Brown Swiss Cattle Breeders' Association",
    "American Dexter Cattle Association",
  ],
  sheep: [
    "Katahdin Hair Sheep International",
    "United Suffolk Sheep Association",
    "Continental Dorset Club",
    "American Hampshire Sheep Association",
    "American Dorper Sheep Breeders' Society",
  ],
  goat: [
    "American Dairy Goat Association (ADGA)",
    "American Boer Goat Association",
    "American Kiko Goat Association",
  ],
  pig: ["National Swine Registry", "American Berkshire Association"],
  horse: [
    "American Quarter Horse Association (AQHA)",
    "The Jockey Club",
    "Arabian Horse Association",
    "American Paint Horse Association",
    "Appaloosa Horse Club",
    "American Morgan Horse Association",
    "American Miniature Horse Association",
  ],
}

export function associationsFor(species: Species, breed: string | null): string[] {
  const list = ASSOCIATIONS[species]
  if (species === "cattle" && breed === "Mini Jersey") {
    const mini = list.filter((name) => /miniature|mini jersey|imcbr/i.test(name))
    const rest = list.filter((name) => !mini.includes(name))
    return [...mini, ...rest]
  }
  return list
}
