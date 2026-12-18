import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import KPICard from '../components/KPICard'
import DataTable from '../components/DataTable'
import Skeleton from '../components/Skeleton'
import { fmtInt, fmtDate } from '../lib/format'
import { ADMIN_FILTER_PROPS } from '../lib/metrics'
import { offerExpiryList, expiryLabel, OFFER_SOON_DAYS, OFFER_MONTH_DAYS } from '../lib/offers'

const BAND_ORDER = ['Expired', `Within ${OFFER_SOON_DAYS} days`, `Within ${OFFER_MONTH_DAYS} days`, 'Later']

export default function OfferExpiry() {
  // A watch list, so the date range is not applied: a case created months ago can have an offer expiring next week.
  const { allRows, loading, openDrilldown } = useData()

  const m = useMemo(() => {
    const list = offerExpiryList(allRows)
    const band = (name) => list.filter((r) => r.__band === name)
    return {
      list,
      expired: band('Expired'),
      soon: band(`Within ${OFFER_SOON_DAYS} days`),
      month: list.filter((r) => r.__daysLeft >= 0 && r.__daysLeft <= OFFER_MONTH_DAYS),
    }
  }, [allRows])

  const drillCols = [
    { key: 'offer_expiry_date', label: 'Offer Expiry', render: (r) => fmtDate(r.offer_expiry_date) },
    { key: 'pipeline_stage', label: 'Stage' },
    { key: 'offer_status', label: 'Offer Status' },
  ]

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KPICard
          label="Offer Expired, Case Open"
          value={fmtInt(m.expired.length)}
          alert={m.expired.length > 0}
          onClick={() => openDrilldown(`Offers expired on open cases: ${fmtInt(m.expired.length)}`, m.expired, drillCols)}
        />
        <KPICard
          label={`Expiring in ${OFFER_SOON_DAYS} Days`}
          value={fmtInt(m.soon.length)}
          alert={m.soon.length > 0}
          onClick={() => openDrilldown(`Offers expiring in the next ${OFFER_SOON_DAYS} days: ${fmtInt(m.soon.length)}`, m.soon, drillCols)}
        />
        <KPICard
          label={`Expiring in ${OFFER_MONTH_DAYS} Days`}
          value={fmtInt(m.month.length)}
          onClick={() => openDrilldown(`Offers expiring in the next ${OFFER_MONTH_DAYS} days: ${fmtInt(m.month.length)}`, m.month, drillCols)}
        />
        <KPICard
          label="Open Cases With an Expiry Date"
          value={fmtInt(m.list.length)}
          sub="Completed, lost and abandoned cases left out"
        />
      </div>

      {loading ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-ink mb-1">Offer Expiry Watch List</h2>
          <p className="text-xs text-muted mb-4">
            Open cases with an Offer Expiry Date on the client record, soonest expiry first. Cases with no Offer Expiry Date entered do not appear here.
          </p>
          <DataTable
            columns={[
              { key: 'client_name', label: 'Client' },
              { key: 'pipeline_stage', label: 'Stage' },
              { key: 'offer_status', label: 'Offer Status' },
              { key: 'offer_time', label: 'Offer Issued', render: (r) => fmtDate(r.offer_time), rawForCsv: (r) => fmtDate(r.offer_time) },
              {
                key: 'offer_expiry_date',
                label: 'Offer Expiry',
                render: (r) => fmtDate(r.offer_expiry_date),
                rawForCsv: (r) => fmtDate(r.offer_expiry_date),
                sortValue: (r) => r.__daysLeft,
              },
              {
                key: '__daysLeft',
                label: 'Time Left',
                render: (r) => (
                  <span className={r.__daysLeft < 0 ? 'text-red-600 font-medium' : r.__daysLeft <= OFFER_SOON_DAYS ? 'text-amber-600 font-medium' : ''}>
                    {expiryLabel(r.__daysLeft)}
                  </span>
                ),
                rawForCsv: (r) => expiryLabel(r.__daysLeft),
              },
              { key: 'completion_date', label: 'Expected Completion', render: (r) => fmtDate(r.completion_date), rawForCsv: (r) => fmtDate(r.completion_date) },
              { key: 'admin', label: 'Admin' },
              { key: 'advisor_name', label: 'Advisor' },
            ]}
            rows={m.list}
            filters={[
              { key: '__band', label: 'Expiry', allowedValues: BAND_ORDER },
              { key: 'admin', label: 'Admin', ...ADMIN_FILTER_PROPS },
              { key: 'advisor_name', label: 'Advisor', blankLabel: '(No advisor assigned)' },
            ]}
            pageSize={25}
            exportName="offer_expiry_watch_list"
          />
        </div>
      )}
    </div>
  )
}
