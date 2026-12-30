/** Part of the ordinary white page people see first. It has no meaning of its own, so screen readers skip it. */
export function PlainQuotation() {
  return (
    <div aria-hidden="true" className="plain-only">
      <p data-plain-item className="text-2xl">Quotation</p>
      <table data-plain-item className="mt-4 w-full border-collapse text-left text-lg">
        <thead><tr className="bg-[#4472c4] text-white"><th className="px-3 py-2 font-normal">Item</th><th className="px-3 py-2 text-right font-normal">Price</th></tr></thead>
        <tbody>
          {['Website', 'Modern', '5 pages', 'Quickly'].map((item, index) => (
            <tr key={item} className={index % 2 ? 'bg-white' : 'bg-[#d9e2f3]'}><td className="border border-[#b4c6e7] px-3 py-2">{item}</td><td className="border border-[#b4c6e7] px-3 py-2 text-right">?</td></tr>
          ))}
          <tr><td className="border border-[#b4c6e7] px-3 py-2">Total</td><td className="border border-[#b4c6e7] px-3 py-2 text-right">?</td></tr>
        </tbody>
      </table>
    </div>
  );
}
