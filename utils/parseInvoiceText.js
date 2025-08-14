export const parseInvoiceText = (text) => {
  try {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

    let invoiceId = '';
    let supplier = '';
    let buyer = '';
    let total = 0;
    let currency = 'EUR';
    const items = [];

    for (const line of lines) {
      if (/invoice id/i.test(line)) {
        invoiceId = line.split(':')[1]?.trim();
      }

      if (/supplier/i.test(line)) {
        supplier = line.split(':')[1]?.trim();
      }

      if (/buyer/i.test(line)) {
        buyer = line.split(':')[1]?.trim();
      }

      if (/item/i.test(line) && /qty/i.test(line) && /price/i.test(line)) {
        const descMatch = line.match(/item:\s*(.*?),/i);
        const qtyMatch = line.match(/qty:\s*(\d+)/i);
        const priceMatch = line.match(/price:\s*(\d+)/i);

        if (descMatch && qtyMatch && priceMatch) {
          items.push({
            description: descMatch[1],
            quantity: parseInt(qtyMatch[1]),
            price: parseFloat(priceMatch[1]),
          });
        }
      }

      if (/total/i.test(line)) {
        const totalMatch = line.match(/([\d.]+)\s*(EUR|USD|GBP)?/i);
        if (totalMatch) {
          total = parseFloat(totalMatch[1]);
          currency = totalMatch[2] || 'EUR';
        }
      }
    }

    return {
      invoiceId,
      supplier,
      buyer,
      items,
      total,
      currency,
    };
  } catch (err) {
    console.error('Parsing failed:', err.message);
    return null;
  }
};
