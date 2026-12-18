import { describe, it, expect } from 'vitest'
import { offerExpiryList, offerBand, expiryLabel, parseDay } from './offers'

const now = new Date(2026, 11, 18, 15, 0) // 18 Dec 2026, afternoon
const row = (id, expiry, extra = {}) => ({ opportunity_id: id, contact_id: `c${id}`, client_name: id, offer_expiry_date: expiry, pipeline_stage: 'Offer Issued', case_status: 'open', ...extra })

describe('offerExpiryList', () => {
  it('keeps open cases with an expiry date, soonest first, with days left counted in whole days', () => {
    const list = offerExpiryList([row('a', '2027-01-31'), row('b', '2026-12-20'), row('c', '2026-12-10'), row('d', '')], now)
    expect(list.map((r) => r.opportunity_id)).toEqual(['c', 'b', 'a'])
    expect(list.map((r) => r.__daysLeft)).toEqual([-8, 2, 44])
    expect(list.map((r) => r.__band)).toEqual(['Expired', 'Within 14 days', 'Later'])
  })

  it('leaves out completed and lost or abandoned cases', () => {
    const list = offerExpiryList([
      row('a', '2027-01-05', { pipeline_stage: 'Completion' }),
      row('b', '2027-01-05', { case_status: 'lost' }),
      row('c', '2027-01-05', { case_status: 'abandoned' }),
      row('d', '2027-01-05'),
    ], now)
    expect(list.map((r) => r.opportunity_id)).toEqual(['d'])
  })

  it('lists a case once and ignores dates it cannot read', () => {
    expect(offerExpiryList([row('a', '2027-01-05'), row('a', '2027-01-05'), row('b', 'soon')], now)).toHaveLength(1)
  })
})

describe('helpers', () => {
  it('bands and labels', () => {
    expect([offerBand(0), offerBand(14), offerBand(15), offerBand(30), offerBand(31)]).toEqual(['Within 14 days', 'Within 14 days', 'Within 30 days', 'Within 30 days', 'Later'])
    expect([expiryLabel(-3), expiryLabel(0), expiryLabel(5)]).toEqual(['Expired 3d ago', 'Expires today', '5d left'])
  })

  it('reads a date as a local day, ISO timestamps included', () => {
    expect(parseDay('2027-03-31').getDate()).toBe(31)
    expect(parseDay('2027-03-31T00:00:00.000Z').getDate()).toBe(31)
    expect(parseDay('')).toBeNull()
  })
})
