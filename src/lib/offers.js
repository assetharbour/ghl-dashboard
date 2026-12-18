import { isBlank } from './format'
import { isCompleted, isLostOrAbandoned } from './metrics'

// Offer Expiry report (Anita, 18 Dec 2026): open cases whose mortgage offer has an expiry date, soonest first, so the
// team can chase completion before the offer runs out. The date is the contact field Offer Expiry Date
// (offer_expiry_date), entered by hand in GHL. Completed cases and lost / abandoned cases are left out: their offer no
// longer needs watching.
export const OFFER_SOON_DAYS = 14
export const OFFER_MONTH_DAYS = 30

/** A YYYY-MM-DD (or ISO) date as local midnight, so a day count never shifts with the timezone. */
export function parseDay(s) {
  if (isBlank(s)) return null
  const m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

export function offerBand(daysLeft) {
  if (daysLeft < 0) return 'Expired'
  if (daysLeft <= OFFER_SOON_DAYS) return `Within ${OFFER_SOON_DAYS} days`
  if (daysLeft <= OFFER_MONTH_DAYS) return `Within ${OFFER_MONTH_DAYS} days`
  return 'Later'
}

/** Open cases with an Offer Expiry Date, one row per case, soonest expiry first, each with __daysLeft and __band. */
export function offerExpiryList(rows, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const seen = new Set()
  const out = []
  for (const r of rows) {
    const expiry = parseDay(r.offer_expiry_date)
    if (!expiry || isCompleted(r) || isLostOrAbandoned(r)) continue
    const key = r.opportunity_id || r.contact_id
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    const daysLeft = Math.round((expiry.getTime() - today.getTime()) / 86400000)
    out.push({ ...r, __daysLeft: daysLeft, __band: offerBand(daysLeft) })
  }
  return out.sort((a, b) => a.__daysLeft - b.__daysLeft)
}

export function expiryLabel(daysLeft) {
  if (daysLeft < 0) return `Expired ${Math.abs(daysLeft)}d ago`
  if (daysLeft === 0) return 'Expires today'
  return `${daysLeft}d left`
}
