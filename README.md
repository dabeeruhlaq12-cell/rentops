# RentOps

**Rental operations without double-booking.** For businesses that rent out physical equipment: event infrastructure, AC and cooler rental, generators, furniture, scaffolding, audio and lighting, construction tools. RentOps answers four questions all day: *what's free, what's going out, what's late, and what's earning?*

## Features

- **Quantity-based availability.** For each asset and day it knows how many units are held by confirmed or dispatched bookings. Quotes don't hold stock until confirmed.
- **No double-booking.** The booking form shows units free for the exact dates and blocks the save if any line would over-commit, naming the first day it clashes.
- **Service buffer days** keep returned gear unavailable while it's cleaned or repaired.
- **Overdue gear keeps holding stock** until it actually comes back, so you never promise units that are still on someone else's site.
- **Dispatch and returns.** Record returns as good, damaged or missing. Partial returns keep the booking open.
- **Invoices.** Qty × days × rate, with the **weekly rate applied automatically** when it's cheaper. Repair and replacement charges come from damage and missing counts. Also transport, discount, tax and the refundable deposit. Print or save as PDF.
- **Availability calendar.** Free units per asset for the next 21 days, colour-coded.
- **Utilisation.** Unit-days rented against capacity per asset, with fully idle days and simple suggestions: near capacity, add stock; mostly idle, push offers or sell surplus.
- **Today view.** What to dispatch, what's due back, what's overdue.
- Backup and restore as JSON, assets as CSV. Data stays in your browser.

## Run it

```bash
git clone https://github.com/dabeeruhlaq12-cell/rentops && cd rentops
python3 -m http.server 8000   # open http://localhost:8000 → Data → Load sample data
npm test                      # availability, conflicts, billing, returns, utilisation (Node 18+)
```

## Layout

```
lib/core.js   availability engine, conflicts, billing, returns, utilisation, agenda (tested)
app.js        interface
```

## Roadmap

- Multi-user sync and role-based access (owner sees money, crew sees dispatch lists)
- QR asset tags scanned at dispatch and return
- WhatsApp dispatch and return confirmations

## Licence

Source-available. All rights reserved. See [LICENSE](LICENSE).
