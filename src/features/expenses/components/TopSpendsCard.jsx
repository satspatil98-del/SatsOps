import { Flame, Trophy } from 'lucide-react'
import { BiggestBurn } from '../../../components/expenses/BiggestBurn.jsx'
import { TopSpends } from '../../../components/expenses/TopSpends.jsx'
import { Card, CardHeader } from '../../../components/ui/Card.jsx'
import { EmptyState } from '../../../components/ui/EmptyState.jsx'
import { SegmentedControl } from '../../../components/ui/SegmentedControl.jsx'

/** The Top 10 for the month shown, or for all time. */
export function TopSpendsCard({ spends, currency, scope, onScopeChange, periodLabel, className }) {
  return (
    <Card aria-labelledby="top-spends-title" className={className}>
      <CardHeader
        icon={Trophy}
        title="Top 10"
        titleId="top-spends-title"
        action={
          <SegmentedControl
            label="Top 10 for"
            options={[
              { value: 'month', label: 'Month' },
              { value: 'all', label: 'All time' },
            ]}
            value={scope}
            onChange={onScopeChange}
          />
        }
      />
      {spends.length === 0 ? (
        <EmptyState
          icon={Flame}
          title={scope === 'all' ? 'Nothing noted yet' : `Nothing noted in ${periodLabel}`}
          description="Your biggest spends show up here, added up by name, so you can see what burns the most."
          className="pt-4 pb-8"
        />
      ) : (
        <div className="space-y-4 px-5 pb-5">
          <BiggestBurn spend={spends[0]} currency={currency} period={scope === 'all' ? 'all your spending' : periodLabel} />
          <TopSpends spends={spends} currency={currency} />
        </div>
      )}
    </Card>
  )
}
