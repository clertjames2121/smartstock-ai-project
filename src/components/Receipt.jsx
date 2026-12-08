import { formatPHP } from '../utils/format.js'
import { useSettings } from '../context/SettingsContext.jsx'


const Row = ({ left, right, bold }) => (
  <div className={`flex justify-between gap-2 ${bold ? 'font-bold' : ''}`}><span>{left}</span><span>{right}</span></div>
)

// id="receipt" is used by the print styles in index.css: only this block is printed.
export default function Receipt({ sale }) {
  const { settings } = useSettings() // business name, address, phone and footer come from Settings
  return (
    <div id="receipt" className="receipt-paper mx-auto w-full max-w-xs rounded-xl border border-line bg-paper p-5 font-mono text-xs text-ink shadow-sm">
      <div className="text-center">
        <p className="text-sm font-bold">{settings.businessName}</p>
        {settings.address && <p className="text-[10px]">{settings.address}</p>}
        {settings.phone && <p className="text-[10px]">{settings.phone}</p>}
        <p className="text-[10px] text-muted">Demo receipt (not an official receipt)</p>
        <p className="mt-2">{new Date(sale.date).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</p>
        <p>{sale.id}</p>
      </div>
      <hr className="my-2 border-dashed border-muted" />
      <div className="space-y-1.5">
        {sale.items.map((i) => (
          <div key={i.productId}>
            <p>{i.name}</p>
            <Row left={`  ${i.quantity} x ${formatPHP(i.unitPrice)}`} right={formatPHP(i.lineTotal)} />
          </div>
        ))}
      </div>
      <hr className="my-2 border-dashed border-muted" />
      <Row left="Subtotal" right={formatPHP(sale.subtotal)} />
      {sale.discountAmount > 0 && <Row left="Discount" right={`-${formatPHP(sale.discountAmount)}`} />}
      <Row left="TOTAL" right={formatPHP(sale.total)} bold />
      <Row left="Cash" right={formatPHP(sale.cashReceived)} />
      <Row left="Change" right={formatPHP(sale.change)} />
      <hr className="my-2 border-dashed border-muted" />
      <p className="text-center">{settings.receiptFooter}</p>
    </div>
  )
}
