export const SPECIES = ["cattle", "sheep", "goat", "pig", "horse"] as const
export type Species = (typeof SPECIES)[number]

export const SEXES = ["female", "male", "unknown"] as const
export type Sex = (typeof SEXES)[number]

export const STATUSES = ["active", "sold", "deceased", "butchered"] as const
export type Status = (typeof STATUSES)[number]

export const HALTERS = ["not_started", "in_progress", "done"] as const
export type HalterStatus = (typeof HALTERS)[number]

export const A2_STATUSES = ["A2/A2", "A1/A2", "A1/A1", "untested"] as const
export type A2Status = (typeof A2_STATUSES)[number]

export const POLLED_STATUSES = ["PP", "Pp", "pp", "untested"] as const
export type PolledStatus = (typeof POLLED_STATUSES)[number]

export type Animal = {
  id: number
  name: string
  tag: string | null
  species: Species
  sex: Sex
  breed: string | null
  registered: number | null
  association: string | null
  registration_number: string | null
  birth_date: string | null
  birth_height_in: number | null
  birth_weight: string | null
  color_notes: string | null
  status: Status
  status_date: string | null
  status_notes: string | null
  buyer: string | null
  sale_price: string | null
  death_cause: string | null
  death_cause_detail: string | null
  butcher_name: string | null
  live_weight: string | null
  hanging_weight: string | null
  meat_lb: number | null
  meat_cuts: string | null
  processing_cost: string | null
  cut_sheet_key: string | null
  cut_sheet_name: string | null
  user_id: number
  a2_status: A2Status | null
  polled_status: PolledStatus | null
  no_vaccines: number
  sire_animal_id: number | null
  sire_name: string | null
  dam_animal_id: number | null
  dam_name: string | null
  current_height_in: number | null
  notes: string | null
  halter_status: HalterStatus
  halter_age_days: number | null
  created_at: string
  updated_at: string
}

export type ButcherCut = {
  id: number
  animal_id: number
  cut: string
  lb: number | null
  packages: number | null
  price: string | null
  notes: string | null
}

export type SpeciesSetting = {
  species: Species
  cycle_days: number
  gestation_days: number
  hoof_interval_days: number
  halter_start_age_days: number
}

export type Treatment = {
  id: number
  animal_id: number
  name: string
  dose: string | null
  given_on: string
  route: string | null
  notes: string | null
  withdrawal_date: string | null
}

export type Vaccine = {
  id: number
  animal_id: number
  name: string
  given_on: string
  notes: string | null
}

export type Heat = {
  id: number
  animal_id: number
  observed_on: string
  cycle_days: number
  notes: string | null
}

export type Breeding = {
  id: number
  animal_id: number
  bred_on: string | null
  sire_animal_id: number | null
  sire_name: string | null
  gestation_days: number | null
  notes: string | null
  actual_birth_date: string | null
  outcome: string | null
}

export type HoofTrim = {
  id: number
  animal_id: number
  trimmed_on: string
  interval_days: number
  notes: string | null
}

export type HerdNote = {
  id: number
  animal_id: number | null
  year: number | null
  note: string
  source: string | null
}

export type ImportLogEntry = {
  id: number
  kind: string
  detail: string
}
