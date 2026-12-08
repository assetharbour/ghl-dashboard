import { GoogleAuth } from 'google-auth-library'
import { createdByLocks } from './_locks.js'
import { isAuthorized } from './_auth.js'

// Server-side reader for the private Leads sheet. The browser never talks to
// Google: it calls this function, which reads the sheet with the service
// account. The credentials never leave the server.

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly'
const CACHE_MS = 30_000

// Sensitive financial/policy columns the dashboard never displays; dropped here
// so they never leave the server.
const OMIT_COLUMNS = new Set([
  'protection_provider',
  'protection_policy_number',
  'protection_premium',
  'protection_cover_amount',
  'broker_fee',
  'expected_procuration_fee',
  'solicitor_commission',
])

let auth
let cache = { at: 0, body: null }
let inflight = null

function google() {
  auth ??= new GoogleAuth({
    credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON),
    scopes: [SCOPE],
  })
  return auth
}

async function readTab(sheetId, tab) {
  const res = await google().request({
    url: `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(tab)}`,
  })
  return res.data.values || []
}

// The audit tabs are written by the sync's field audit (FIELD_AUDIT=on). Until it has run once they do not
// exist, and Google answers a missing tab with an error, so an unreadable tab is an empty tab here and
// the Leads data keeps working.
async function readOptionalTab(sheetId, tab) {
  try {
    return await readTab(sheetId, tab)
  } catch (err) {
    console.warn(`optional tab ${tab} not readable:`, err?.message || err)
    return []
  }
}

function dropColumns(values) {
  if (!values.length) return values
  const keep = values[0].map((header) => !OMIT_COLUMNS.has(header))
  return values.map((row) => row.filter((_, i) => keep[i] !== false))
}

// Every tab the dashboard needs, in one Google request. Google allows about 60 reads a minute and the sync shares
// the same account, so one batchGet instead of eight separate reads matters.
const REQUIRED_TABS = ['Leads', 'Sync_Log']
const OPTIONAL_TABS = ['Appointments', 'Flags', 'Field_Locks', 'Call_Evidence', 'Call_Activity', 'Lead_Speed']

async function readAll(sheetId) {
  const tabs = [...REQUIRED_TABS, ...OPTIONAL_TABS]
  try {
    const query = tabs.map((tab) => `ranges=${encodeURIComponent(tab)}`).join('&')
    const res = await google().request({
      url: `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchGet?${query}`,
    })
    const ranges = res.data.valueRanges || []
    if (ranges.length === tabs.length) return ranges.map((r) => r.values || [])
    console.warn(`batch read returned ${ranges.length} of ${tabs.length} tabs; reading them one by one`)
  } catch (err) {
    // Out of quota: reading the tabs one by one would only make it worse.
    if (err?.response?.status === 429) throw err
    // A missing optional tab fails the whole batch (Google: "Unable to parse range"), so fall back to one read per tab.
    console.warn('batch read failed, reading tabs one by one:', err?.message || err)
  }
  return Promise.all([
    ...REQUIRED_TABS.map((tab) => readTab(sheetId, tab)),
    ...OPTIONAL_TABS.map((tab) => readOptionalTab(sheetId, tab)),
  ])
}

async function load() {
  const sheetId = process.env.GOOGLE_SHEET_ID
  const [leads, log, appointments, flags, locks, callEvidence, callActivity, leadSpeed] = await readAll(sheetId)
  // The dashboard only needs the newest Sync_Log row (for "Updated X min ago").
  return {
    leads: dropColumns(leads),
    log: log.length > 1 ? [log[0], log[log.length - 1]] : log,
    appointments,
    flags,
    locks: createdByLocks(locks),
    // Ids, staff names, durations and counts only: the sync never writes a phone number into these tabs.
    callEvidence,
    callActivity,
    leadSpeed,
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')

  if (!isAuthorized(req.headers.authorization)) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Asset Harbour Reporting Dashboard"')
    return res.status(401).json({ error: 'unauthorized' })
  }
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'method_not_allowed' })
  }

  const fresh = cache.body !== null && Date.now() - cache.at < CACHE_MS
  try {
    if (!fresh) {
      // One Google read shared by every request that arrives while it is running.
      inflight ??= load()
        .then((body) => {
          cache = { at: Date.now(), body }
        })
        .finally(() => {
          inflight = null
        })
      await inflight
    }
    res.setHeader('X-Leads-Cache', fresh ? 'hit' : 'miss')
    return res.status(200).json(cache.body)
  } catch (err) {
    console.error('leads proxy failed:', err?.message || err)
    if (cache.body) {
      // Serve the last good data rather than blanking the dashboard.
      res.setHeader('X-Leads-Cache', 'stale')
      return res.status(200).json(cache.body)
    }
    return res.status(502).json({ error: 'upstream_failed' })
  }
}
